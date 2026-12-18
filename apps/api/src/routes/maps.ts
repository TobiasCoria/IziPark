import type { FastifyInstance } from "fastify";
import type {
  CopilotParkingCatalogItem,
  MapsDestinationParkingInsightResponse,
  MapsDestinationParkingInsightRequest,
  MapsPlaceResolution,
  MapsPlaceResolveRequest,
  MapsParkingNearbyResponse,
  MapsParkingNearbyRequest,
  MapsPlacesAutocompleteRequest,
  MapsPlacesAutocompleteResponse,
  MapsRouteRequest,
  MapsRouteResponse,
} from "@izipark/contracts";
import { sendApiError } from "../http/apiError.js";
import { allowApiRequest } from "../platform/rateLimiter.js";
import { recordProviderRequest } from "../platform/telemetry.js";
import type {
  decodeGooglePolyline,
  distanceBetweenCoordinates,
  loadCopilotCatalogForAnswer,
} from "../app.js";

interface MapsRouteDependencies {
  parkingInsightCache: Map<
    string,
    { expiresAt: number; response: MapsDestinationParkingInsightResponse }
  >;
  loadCopilotCatalogForAnswer: typeof loadCopilotCatalogForAnswer;
  distanceBetweenCoordinates: typeof distanceBetweenCoordinates;
  decodeGooglePolyline: typeof decodeGooglePolyline;
}

export function registerMapsRoutes(
  app: FastifyInstance,
  dependencies: MapsRouteDependencies,
) {
  const {
    parkingInsightCache,
    loadCopilotCatalogForAnswer,
    distanceBetweenCoordinates,
    decodeGooglePolyline,
  } = dependencies;
  app.post<{ Body: MapsRouteRequest }>(
    "/v1/maps/route",
    {
      schema: {
        body: {
          type: "object",
          required: ["origin", "destination", "travelMode"],
          additionalProperties: false,
          properties: {
            origin: {
              type: "object",
              required: ["latitude", "longitude"],
              additionalProperties: false,
              properties: {
                latitude: { type: "number", minimum: -90, maximum: 90 },
                longitude: { type: "number", minimum: -180, maximum: 180 },
              },
            },
            destination: {
              type: "object",
              required: ["latitude", "longitude"],
              additionalProperties: false,
              properties: {
                latitude: { type: "number", minimum: -90, maximum: 90 },
                longitude: { type: "number", minimum: -180, maximum: 180 },
              },
            },
            travelMode: { type: "string", enum: ["DRIVE", "WALK"] },
            trafficAware: { type: "boolean" },
          },
        },
      },
    },
    async (request, reply): Promise<MapsRouteResponse | unknown> => {
      if (!(await allowApiRequest("maps:route", request.ip, 60))) {
        return sendApiError(
          reply,
          request.id,
          429,
          "MAPS_ROUTE_RATE_LIMITED",
          "Alcanzaste el límite temporal de consultas de ruta. Esperá un minuto y probá de nuevo.",
          true,
        );
      }
      const apiKey = process.env.GOOGLE_MAPS_ROUTES_API_KEY?.trim();
      if (!apiKey) {
        return sendApiError(
          reply,
          request.id,
          503,
          "GOOGLE_MAPS_ROUTES_NOT_CONFIGURED",
          "La ruta de Google Maps todavía no está configurada para esta app.",
          true,
        );
      }

      try {
        recordProviderRequest(request, "google_routes", "route");
        const response = await fetch(
          "https://routes.googleapis.com/directions/v2:computeRoutes",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "X-Goog-Api-Key": apiKey,
              "X-Goog-FieldMask":
                "routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline",
            },
            body: JSON.stringify({
              origin: { location: { latLng: request.body.origin } },
              destination: { location: { latLng: request.body.destination } },
              travelMode: request.body.travelMode,
              ...(request.body.travelMode === "DRIVE"
                ? {
                    routingPreference: request.body.trafficAware
                      ? "TRAFFIC_AWARE"
                      : "TRAFFIC_UNAWARE",
                  }
                : {}),
              languageCode: "es-AR",
              units: "METRIC",
            }),
            signal: AbortSignal.timeout(15_000),
          },
        );
        if (!response.ok) {
          const providerResponse = (await response.text()).slice(0, 1_000);
          let providerCode = "";
          try {
            const parsed = JSON.parse(providerResponse) as {
              error?: {
                status?: unknown;
                details?: Array<{ reason?: unknown }>;
              };
            };
            providerCode = [
              typeof parsed.error?.status === "string"
                ? parsed.error.status
                : "",
              typeof parsed.error?.details?.[0]?.reason === "string"
                ? parsed.error.details[0].reason
                : "",
            ]
              .filter(Boolean)
              .join(" · ");
          } catch {
            // Keep the public response free of provider payloads and secrets.
          }
          console.error("[maps][routes] Google returned an HTTP error", {
            status: response.status,
            body: providerResponse,
          });
          return sendApiError(
            reply,
            request.id,
            response.status === 429 ? 429 : 502,
            "GOOGLE_MAPS_ROUTE_FAILED",
            response.status === 403
              ? `Google Routes rechazó la clave o sus permisos (403${providerCode ? ` · ${providerCode}` : ""}). Habilitá Routes API para la clave del servidor.`
              : `Google Maps no pudo calcular esa ruta (HTTP ${response.status}${providerCode ? ` · ${providerCode}` : ""}).`,
            true,
          );
        }

        const payload = (await response.json()) as {
          routes?: Array<{
            distanceMeters?: unknown;
            duration?: unknown;
            staticDuration?: unknown;
            polyline?: { encodedPolyline?: unknown };
          }>;
        };
        const route = payload.routes?.[0];
        const encodedPolyline = route?.polyline?.encodedPolyline;
        const durationSeconds =
          typeof route?.duration === "string"
            ? Number.parseFloat(route.duration.replace(/s$/, ""))
            : Number.NaN;
        const staticDurationSeconds =
          typeof route?.staticDuration === "string"
            ? Number.parseFloat(route.staticDuration.replace(/s$/, ""))
            : Number.NaN;
        const coordinates =
          typeof encodedPolyline === "string"
            ? decodeGooglePolyline(encodedPolyline)
            : [];
        if (
          coordinates.length < 2 ||
          typeof route?.distanceMeters !== "number" ||
          !Number.isFinite(durationSeconds)
        ) {
          return sendApiError(
            reply,
            request.id,
            502,
            "GOOGLE_MAPS_ROUTE_INVALID",
            "Google Maps no devolvió una ruta válida para este recorrido.",
            true,
          );
        }

        return {
          provider: "google_routes",
          travelMode: request.body.travelMode,
          distanceMeters: route.distanceMeters,
          durationSeconds,
          ...(request.body.travelMode === "DRIVE" && request.body.trafficAware
            ? {
                trafficAware: true,
                ...(Number.isFinite(staticDurationSeconds)
                  ? {
                      staticDurationSeconds,
                      trafficDelaySeconds: Math.max(
                        0,
                        durationSeconds - staticDurationSeconds,
                      ),
                    }
                  : {}),
              }
            : {}),
          coordinates,
          retrievedAt: new Date().toISOString(),
        };
      } catch (error) {
        console.error("[maps][routes] Request to Google failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        return sendApiError(
          reply,
          request.id,
          502,
          "GOOGLE_MAPS_ROUTE_UNAVAILABLE",
          "No pudimos conectarnos con el servicio de rutas de Google Maps.",
          true,
        );
      }
    },
  );

  app.post<{ Body: MapsPlacesAutocompleteRequest }>(
    "/v1/maps/places/autocomplete",
    {
      schema: {
        body: {
          type: "object",
          required: ["input", "sessionToken"],
          additionalProperties: false,
          properties: {
            input: { type: "string", minLength: 3, maxLength: 200 },
            sessionToken: { type: "string", minLength: 8, maxLength: 128 },
            locationBias: {
              type: "object",
              required: ["latitude", "longitude"],
              additionalProperties: false,
              properties: {
                latitude: { type: "number", minimum: -90, maximum: 90 },
                longitude: { type: "number", minimum: -180, maximum: 180 },
              },
            },
          },
        },
      },
    },
    async (
      request,
      reply,
    ): Promise<MapsPlacesAutocompleteResponse | unknown> => {
      if (!(await allowApiRequest("maps:autocomplete", request.ip, 90))) {
        return sendApiError(
          reply,
          request.id,
          429,
          "PLACES_RATE_LIMITED",
          "Alcanzaste el límite temporal de búsquedas de direcciones.",
          true,
        );
      }
      const apiKey = process.env.GOOGLE_MAPS_PLACES_API_KEY?.trim();
      if (!apiKey) {
        return sendApiError(
          reply,
          request.id,
          503,
          "GOOGLE_MAPS_PLACES_NOT_CONFIGURED",
          "La búsqueda de direcciones de Google todavía no está configurada.",
          true,
        );
      }

      try {
        recordProviderRequest(request, "google_places", "autocomplete");
        const response = await fetch(
          "https://places.googleapis.com/v1/places:autocomplete",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "X-Goog-Api-Key": apiKey,
              "X-Goog-FieldMask":
                "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text",
            },
            body: JSON.stringify({
              input: request.body.input.trim(),
              sessionToken: request.body.sessionToken,
              includedRegionCodes: ["ar"],
              locationBias: {
                circle: {
                  center: request.body.locationBias ?? {
                    latitude: -32.9468,
                    longitude: -60.6393,
                  },
                  radius: 25_000,
                },
              },
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (!response.ok) {
          const providerResponse = (await response.text()).slice(0, 1_000);
          console.error(
            "[maps][places][autocomplete] Google returned an HTTP error",
            {
              status: response.status,
              body: providerResponse,
            },
          );
          return sendApiError(
            reply,
            request.id,
            response.status === 429 ? 429 : 502,
            "GOOGLE_MAPS_PLACES_FAILED",
            "Google Maps no pudo buscar esa dirección en este momento.",
            true,
          );
        }
        const payload = (await response.json()) as {
          suggestions?: Array<{
            placePrediction?: {
              placeId?: unknown;
              text?: { text?: unknown };
              structuredFormat?: {
                mainText?: { text?: unknown };
                secondaryText?: { text?: unknown };
              };
            };
          }>;
        };
        const suggestions = (payload.suggestions ?? []).flatMap(
          ({ placePrediction }) => {
            const placeId = placePrediction?.placeId;
            const name =
              placePrediction?.structuredFormat?.mainText?.text ??
              placePrediction?.text?.text;
            const address =
              placePrediction?.structuredFormat?.secondaryText?.text ??
              "Rosario, Santa Fe";
            return typeof placeId === "string" &&
              typeof name === "string" &&
              typeof address === "string"
              ? [{ placeId, name, address }]
              : [];
          },
        );
        return {
          provider: "google_places",
          suggestions,
          retrievedAt: new Date().toISOString(),
        };
      } catch (error) {
        const providerError =
          error instanceof Error ? error : new Error(String(error));
        const cause = providerError.cause;
        const causeCode =
          typeof cause === "object" && cause !== null && "code" in cause
            ? String(cause.code)
            : undefined;
        console.error("[maps][places][autocomplete] Google request failed", {
          name: providerError.name,
          message: providerError.message,
          ...(causeCode ? { causeCode } : {}),
        });
        return sendApiError(
          reply,
          request.id,
          502,
          "GOOGLE_MAPS_PLACES_UNAVAILABLE",
          "No pudimos conectarnos con la búsqueda de Google Maps.",
          true,
        );
      }
    },
  );

  app.post<{ Body: MapsPlaceResolveRequest }>(
    "/v1/maps/places/resolve",
    {
      schema: {
        body: {
          type: "object",
          required: ["placeId", "sessionToken"],
          additionalProperties: false,
          properties: {
            placeId: { type: "string", minLength: 1, maxLength: 200 },
            sessionToken: { type: "string", minLength: 8, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply): Promise<MapsPlaceResolution | unknown> => {
      if (!(await allowApiRequest("maps:resolve", request.ip, 60))) {
        return sendApiError(
          reply,
          request.id,
          429,
          "PLACES_RATE_LIMITED",
          "Alcanzaste el límite temporal de consultas de direcciones.",
          true,
        );
      }
      const apiKey = process.env.GOOGLE_MAPS_PLACES_API_KEY?.trim();
      if (!apiKey) {
        return sendApiError(
          reply,
          request.id,
          503,
          "GOOGLE_MAPS_PLACES_NOT_CONFIGURED",
          "La búsqueda de direcciones de Google todavía no está configurada.",
          true,
        );
      }

      try {
        recordProviderRequest(request, "google_places", "place_resolve");
        const response = await fetch(
          `https://places.googleapis.com/v1/places/${encodeURIComponent(request.body.placeId)}?sessionToken=${encodeURIComponent(request.body.sessionToken)}&languageCode=es&regionCode=AR`,
          {
            headers: {
              "X-Goog-Api-Key": apiKey,
              "X-Goog-FieldMask": "id,displayName,formattedAddress,location",
            },
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (!response.ok) {
          return sendApiError(
            reply,
            request.id,
            response.status === 429 ? 429 : 502,
            "GOOGLE_MAPS_PLACE_FAILED",
            "Google Maps no pudo ubicar el destino seleccionado.",
            true,
          );
        }
        const place = (await response.json()) as {
          id?: unknown;
          displayName?: { text?: unknown };
          formattedAddress?: unknown;
          location?: { latitude?: unknown; longitude?: unknown };
        };
        if (
          typeof place.id !== "string" ||
          typeof place.displayName?.text !== "string" ||
          typeof place.formattedAddress !== "string" ||
          typeof place.location?.latitude !== "number" ||
          typeof place.location.longitude !== "number"
        ) {
          return sendApiError(
            reply,
            request.id,
            502,
            "GOOGLE_MAPS_PLACE_INVALID",
            "Google Maps no devolvió una ubicación válida.",
            true,
          );
        }
        return {
          provider: "google_places",
          placeId: place.id,
          name: place.displayName.text,
          address: place.formattedAddress,
          location: {
            latitude: place.location.latitude,
            longitude: place.location.longitude,
          },
        };
      } catch {
        return sendApiError(
          reply,
          request.id,
          502,
          "GOOGLE_MAPS_PLACE_UNAVAILABLE",
          "No pudimos resolver esa dirección en este momento.",
          true,
        );
      }
    },
  );

  app.post<{ Body: MapsDestinationParkingInsightRequest }>(
    "/v1/maps/places/parking-insight",
    {
      schema: {
        body: {
          type: "object",
          required: ["placeId"],
          additionalProperties: false,
          properties: {
            placeId: { type: "string", minLength: 1, maxLength: 200 },
          },
        },
      },
    },
    async (
      request,
      reply,
    ): Promise<MapsDestinationParkingInsightResponse | unknown> => {
      if (!(await allowApiRequest("maps:parking-insight", request.ip, 20))) {
        return sendApiError(
          reply,
          request.id,
          429,
          "PARKING_INSIGHT_RATE_LIMITED",
          "Alcanzaste el límite temporal de estimaciones de estacionamiento.",
          true,
        );
      }

      const disabledResponse: MapsDestinationParkingInsightResponse = {
        provider: "google_geocoding_v4alpha",
        status: "disabled",
        availability: "AVAILABILITY_UNSPECIFIED",
        retrievedAt: new Date().toISOString(),
      };
      if (process.env.GOOGLE_MAPS_PARKING_INSIGHTS_ENABLED?.trim() !== "true") {
        return disabledResponse;
      }

      const cached = parkingInsightCache.get(request.body.placeId);
      if (cached && cached.expiresAt > Date.now()) return cached.response;
      if (cached) parkingInsightCache.delete(request.body.placeId);

      const apiKey = process.env.GOOGLE_MAPS_PLACES_API_KEY?.trim();
      if (!apiKey) {
        return sendApiError(
          reply,
          request.id,
          503,
          "GOOGLE_MAPS_GEOCODING_NOT_CONFIGURED",
          "La estimación de estacionamiento de Google no está configurada.",
          true,
        );
      }

      try {
        recordProviderRequest(request, "google_places", "parking_insight");
        const response = await fetch(
          "https://geocode.googleapis.com/v4alpha/geocode/destinations",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "X-Goog-Api-Key": apiKey,
              "X-Goog-FieldMask": "destinations.parkingOptions.availability",
            },
            body: JSON.stringify({
              place: `places/${request.body.placeId}`,
            }),
            signal: AbortSignal.timeout(8_000),
          },
        );
        if (!response.ok) {
          return sendApiError(
            reply,
            request.id,
            response.status === 429 ? 429 : 502,
            "GOOGLE_MAPS_PARKING_INSIGHT_FAILED",
            "Google no pudo estimar la facilidad para estacionar cerca de este destino.",
            true,
          );
        }

        const payload = (await response.json()) as {
          destinations?: Array<{
            parkingOptions?: { availability?: unknown };
          }>;
        };
        const rawAvailability =
          payload.destinations?.[0]?.parkingOptions?.availability;
        const availability =
          rawAvailability === "PLENTY" ||
          rawAvailability === "SOMEWHAT_DIFFICULT" ||
          rawAvailability === "DIFFICULT"
            ? rawAvailability
            : "AVAILABILITY_UNSPECIFIED";
        const result: MapsDestinationParkingInsightResponse = {
          provider: "google_geocoding_v4alpha",
          status:
            availability === "AVAILABILITY_UNSPECIFIED"
              ? "no_data"
              : "available",
          availability,
          retrievedAt: new Date().toISOString(),
        };

        if (parkingInsightCache.size >= 500) {
          const now = Date.now();
          for (const [placeId, entry] of parkingInsightCache) {
            if (entry.expiresAt <= now || parkingInsightCache.size >= 450) {
              parkingInsightCache.delete(placeId);
            }
          }
        }
        parkingInsightCache.set(request.body.placeId, {
          expiresAt: Date.now() + 15 * 60_000,
          response: result,
        });
        return result;
      } catch {
        return sendApiError(
          reply,
          request.id,
          502,
          "GOOGLE_MAPS_PARKING_INSIGHT_UNAVAILABLE",
          "La estimación de estacionamiento de Google no está disponible ahora.",
          true,
        );
      }
    },
  );

  app.post<{ Body: MapsParkingNearbyRequest }>(
    "/v1/maps/parking/nearby",
    {
      schema: {
        body: {
          type: "object",
          required: ["location"],
          additionalProperties: false,
          properties: {
            location: {
              type: "object",
              required: ["latitude", "longitude"],
              additionalProperties: false,
              properties: {
                latitude: { type: "number", minimum: -90, maximum: 90 },
                longitude: { type: "number", minimum: -180, maximum: 180 },
              },
            },
            radiusMeters: { type: "integer", minimum: 100, maximum: 5_000 },
            maxResultCount: { type: "integer", minimum: 1, maximum: 20 },
          },
        },
      },
    },
    async (request, reply): Promise<MapsParkingNearbyResponse | unknown> => {
      if (!(await allowApiRequest("maps:nearby", request.ip, 20))) {
        return sendApiError(
          reply,
          request.id,
          429,
          "PARKING_SEARCH_RATE_LIMITED",
          "Alcanzaste el límite temporal de búsquedas de estacionamiento.",
          true,
        );
      }
      const placesKey = process.env.GOOGLE_MAPS_PLACES_API_KEY?.trim();
      const routesKey = process.env.GOOGLE_MAPS_ROUTES_API_KEY?.trim();
      if (!placesKey || !routesKey) {
        return sendApiError(
          reply,
          request.id,
          503,
          "GOOGLE_MAPS_SEARCH_NOT_CONFIGURED",
          "La búsqueda cercana requiere configurar Google Places y Routes en la API de Izipark.",
          true,
        );
      }

      try {
        recordProviderRequest(request, "google_places", "nearby_search");
        const placesRequest = fetch(
          "https://places.googleapis.com/v1/places:searchNearby",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "X-Goog-Api-Key": placesKey,
              "X-Goog-FieldMask":
                "places.id,places.displayName,places.formattedAddress,places.location",
            },
            body: JSON.stringify({
              includedTypes: ["parking"],
              maxResultCount: Math.min(request.body.maxResultCount ?? 10, 10),
              rankPreference: "DISTANCE",
              locationRestriction: {
                circle: {
                  center: request.body.location,
                  radius: request.body.radiusMeters ?? 5_000,
                },
              },
              languageCode: "es",
              regionCode: "AR",
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        const catalogRequest = loadCopilotCatalogForAnswer(1_000);
        const [placesResponse, hostCatalog] = await Promise.all([
          placesRequest,
          catalogRequest,
        ]);
        if (!placesResponse.ok) {
          const providerResponse = (await placesResponse.text()).slice(
            0,
            1_000,
          );
          console.error(
            "[maps][parking-nearby] Google Places returned an HTTP error",
            {
              status: placesResponse.status,
              body: providerResponse,
            },
          );
          return sendApiError(
            reply,
            request.id,
            placesResponse.status === 429 ? 429 : 502,
            "GOOGLE_MAPS_PARKING_SEARCH_FAILED",
            "Google Maps no pudo buscar estacionamientos en esta zona.",
            true,
          );
        }
        const placesPayload = (await placesResponse.json()) as {
          places?: Array<{
            id?: unknown;
            displayName?: { text?: unknown };
            formattedAddress?: unknown;
            location?: { latitude?: unknown; longitude?: unknown };
          }>;
        };
        const googlePlaces = (placesPayload.places ?? []).flatMap((place) =>
          typeof place.id === "string" &&
          typeof place.displayName?.text === "string" &&
          typeof place.formattedAddress === "string" &&
          typeof place.location?.latitude === "number" &&
          typeof place.location.longitude === "number"
            ? [
                {
                  placeId: place.id,
                  name: place.displayName.text,
                  address: place.formattedAddress,
                  location: {
                    latitude: place.location.latitude,
                    longitude: place.location.longitude,
                  },
                  source: "google_places" as const,
                },
              ]
            : [],
        );
        const hostPlaces = hostCatalog
          .flatMap((item) => {
            const location = item.location;
            if (
              !location ||
              distanceBetweenCoordinates(request.body.location, location) >
                (request.body.radiusMeters ?? 5_000)
            )
              return [];
            const isDuplicate = googlePlaces.some(
              (place) =>
                distanceBetweenCoordinates(place.location, location) < 35 &&
                place.name.trim().toLocaleLowerCase("es") ===
                  item.name.trim().toLocaleLowerCase("es"),
            );
            if (isDuplicate) return [];
            return [
              {
                placeId: `izipark:${item.id}`,
                name: item.name,
                address: `${item.address} · ${item.locality}`,
                location,
                source: "izipark_host" as const,
                garageType: item.garageType,
                listingMode: item.listingMode,
                hourlyRateArs: item.hourlyRateArs,
                weeklyRateArs: item.weeklyRateArs,
                pricingVerification: item.pricingVerification,
                availability: item.availabilityStatus,
                availableSpaces:
                  item.availabilityStatus === "host_reported"
                    ? (item.availableSpaces ?? null)
                    : null,
                availabilityReportedAt: item.availabilityUpdatedAt ?? null,
                covered: item.covered,
                capacity: item.capacity,
                schedule: item.schedule,
                accessRules: item.accessRules,
                restrictions: item.restrictions,
                description: item.description,
                hostDetails: {
                  capacity: item.capacity,
                  covered: item.covered,
                  schedule: item.schedule,
                  hourlyRateArs: item.hourlyRateArs,
                  weeklyRateArs: item.weeklyRateArs,
                  accessRules: item.accessRules,
                  restrictions: item.restrictions,
                  description: item.description,
                },
              },
            ];
          })
          .sort(
            (left, right) =>
              distanceBetweenCoordinates(request.body.location, left.location) -
              distanceBetweenCoordinates(request.body.location, right.location),
          )
          .slice(0, 10);
        const places = [...googlePlaces, ...hostPlaces];
        if (places.length === 0) {
          return {
            provider: "google_places_and_routes",
            walkingLimitSeconds: 600,
            routeStatus: "no_places",
            places: [],
            retrievedAt: new Date().toISOString(),
          };
        }

        recordProviderRequest(request, "google_routes", "walking_matrix");
        const matrixResponse = await fetch(
          "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "X-Goog-Api-Key": routesKey,
              "X-Goog-FieldMask":
                "originIndex,destinationIndex,duration,distanceMeters,condition,status",
            },
            body: JSON.stringify({
              origins: [
                { waypoint: { location: { latLng: request.body.location } } },
              ],
              destinations: places.map(({ location }) => ({
                waypoint: { location: { latLng: location } },
              })),
              travelMode: "WALK",
              languageCode: "es-AR",
              units: "METRIC",
            }),
            signal: AbortSignal.timeout(15_000),
          },
        );
        if (!matrixResponse.ok) {
          const providerResponse = (await matrixResponse.text()).slice(
            0,
            1_000,
          );
          console.error(
            "[maps][parking-nearby] Google Routes matrix returned an HTTP error",
            {
              status: matrixResponse.status,
              body: providerResponse,
            },
          );
          return {
            provider: "google_places_and_routes",
            walkingLimitSeconds: 600,
            routeStatus: "unavailable",
            places: places.map((place) => ({
              ...place,
              straightLineDistanceMeters: Math.round(
                distanceBetweenCoordinates(
                  request.body.location,
                  place.location,
                ),
              ),
              distanceSource: "straight_line" as const,
              availability:
                place.source === "izipark_host"
                  ? place.availability
                  : ("unverified" as const),
            })),
            retrievedAt: new Date().toISOString(),
          };
        }
        const matrixPayload = (await matrixResponse.json()) as Array<{
          destinationIndex?: unknown;
          distanceMeters?: unknown;
          duration?: unknown;
          condition?: unknown;
          status?: { code?: unknown };
        }>;
        const reachable = new Map<
          number,
          { distance: number; duration: number }
        >();
        for (const route of matrixPayload) {
          const duration =
            typeof route.duration === "string"
              ? Number.parseFloat(route.duration.replace(/s$/, ""))
              : Number.NaN;
          if (
            typeof route.destinationIndex === "number" &&
            typeof route.distanceMeters === "number" &&
            Number.isFinite(duration) &&
            duration <= 600 &&
            route.condition === "ROUTE_EXISTS" &&
            (route.status?.code === undefined || route.status.code === 0)
          ) {
            reachable.set(route.destinationIndex, {
              distance: route.distanceMeters,
              duration,
            });
          }
        }
        const nearby = places.flatMap((place, index) => {
          const walking = reachable.get(index);
          return walking
            ? [
                {
                  ...place,
                  walkingDistanceMeters: walking.distance,
                  walkingDurationSeconds: walking.duration,
                  distanceSource: "walking_route" as const,
                  availability:
                    place.source === "izipark_host"
                      ? place.availability
                      : ("unverified" as const),
                },
              ]
            : [];
        });
        return {
          provider: "google_places_and_routes",
          walkingLimitSeconds: 600,
          routeStatus: "measured",
          places: nearby,
          retrievedAt: new Date().toISOString(),
        };
      } catch (error) {
        console.error("[maps][parking-nearby] Google request failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        return sendApiError(
          reply,
          request.id,
          502,
          "GOOGLE_MAPS_PARKING_SEARCH_UNAVAILABLE",
          "No pudimos completar la búsqueda de estacionamientos en este momento.",
          true,
        );
      }
    },
  );
}
