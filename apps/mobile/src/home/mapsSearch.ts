import type {
  MapsCoordinate,
  MapsDestinationParkingInsightRequest,
  MapsDestinationParkingInsightResponse,
  MapsRouteRequest,
  MapsRouteResponse,
  MapsNearbyParkingPlace,
  MapsParkingNearbyRequest,
  MapsParkingNearbyResponse,
  MapsPlaceResolution,
  MapsPlaceSuggestion,
  MapsPlacesAutocompleteResponse,
  MapsPlaceResolveRequest,
} from "@izipark/contracts";
import { isAvailabilityReportFresh } from "@izipark/contracts";
import type { Destination, ParkingOption } from "./fixtures";

const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(
  /\/$/,
  "",
);

export function createMapsSessionToken(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

export async function autocompleteMapsPlace(
  input: string,
  sessionToken: string,
  locationBias: MapsCoordinate | null,
  signal?: AbortSignal,
): Promise<MapsPlaceSuggestion[]> {
  const payload = await postMaps<MapsPlacesAutocompleteResponse>(
    "/v1/maps/places/autocomplete",
    {
      input,
      sessionToken,
      ...(locationBias ? { locationBias } : {}),
    },
    signal,
  );
  // Validate the network payload at runtime too. Google occasionally omits
  // structured text fields, and the mobile UI must never receive null text
  // children from a stale/malformed API response.
  const rawSuggestions: unknown = payload?.suggestions;
  if (!Array.isArray(rawSuggestions)) return [];
  return rawSuggestions.flatMap((raw): MapsPlaceSuggestion[] => {
    if (typeof raw !== "object" || raw === null) return [];
    const candidate = raw as Partial<MapsPlaceSuggestion>;
    const placeId =
      typeof candidate.placeId === "string" ? candidate.placeId.trim() : "";
    const name =
      typeof candidate.name === "string" ? candidate.name.trim() : "";
    const address =
      typeof candidate.address === "string" ? candidate.address.trim() : "";
    if (!placeId || !name) return [];
    return [{ placeId, name, address: address || "Rosario, Santa Fe" }];
  });
}

export async function resolveMapsPlace(
  placeId: string,
  sessionToken: string,
  signal?: AbortSignal,
): Promise<MapsPlaceResolution> {
  return postMaps<MapsPlaceResolution>(
    "/v1/maps/places/resolve",
    {
      placeId,
      sessionToken,
    } satisfies MapsPlaceResolveRequest,
    signal,
  );
}

export async function getMapsDestinationParkingInsight(
  placeId: string,
  signal?: AbortSignal,
): Promise<MapsDestinationParkingInsightResponse> {
  return postMaps<MapsDestinationParkingInsightResponse>(
    "/v1/maps/places/parking-insight",
    { placeId } satisfies MapsDestinationParkingInsightRequest,
    signal,
  );
}

export async function findNearbyParking(
  location: MapsCoordinate,
  signal?: AbortSignal,
): Promise<MapsParkingNearbyResponse> {
  return postMaps<MapsParkingNearbyResponse>(
    "/v1/maps/parking/nearby",
    {
      location,
      radiusMeters: 5_000,
      maxResultCount: 10,
    } satisfies MapsParkingNearbyRequest,
    signal,
  );
}

export async function getMapsRoute(
  origin: MapsCoordinate,
  destination: MapsCoordinate,
  signal?: AbortSignal,
): Promise<MapsRouteResponse> {
  return postMaps<MapsRouteResponse>(
    "/v1/maps/route",
    {
      origin,
      destination,
      travelMode: "DRIVE",
      trafficAware: true,
    } satisfies MapsRouteRequest,
    signal,
  );
}

export function toNearbyParkingOption(
  place: MapsNearbyParkingPlace,
  destination: Destination,
): ParkingOption {
  const fromIzipark = place.source === "izipark_host";
  const host = place.hostDetails;
  const walkMinutes =
    place.walkingDurationSeconds == null
      ? null
      : Math.max(1, Math.round(place.walkingDurationSeconds / 60));
  const distanceNote =
    walkMinutes == null
      ? "Distancia en línea recta; recorrido a pie no disponible."
      : `${walkMinutes} min a pie aprox.`;
  return {
    id: fromIzipark
      ? place.placeId.replace(/^izipark:/, "")
      : `google-place:${place.placeId}`,
    destinationId: destination.id,
    title: place.name,
    address: place.address,
    destinationDistanceMeters:
      place.walkingDistanceMeters ?? place.straightLineDistanceMeters ?? 0,
    ...(place.walkingDurationSeconds != null
      ? { walkingDurationSeconds: place.walkingDurationSeconds }
      : {}),
    distanceSource: place.distanceSource,
    kind:
      fromIzipark &&
      place.garageType === "private" &&
      place.listingMode === "reservable"
        ? "private_space"
        : "traditional_parking",
    note: fromIzipark
      ? `Publicación Izipark aprobada · ${distanceNote} · disponibilidad sin verificar${place.hourlyRateArs == null ? "" : " · tarifa reportada por anfitrión"}.`
      : `Google Maps · ${distanceNote} · acceso, precio y disponibilidad sin confirmar.`,
    latitude: place.location.latitude,
    longitude: place.location.longitude,
    dataSource: fromIzipark ? "verified_catalog" : "google_places",
    listingMode: place.listingMode ?? "informational",
    locationApproximate: false,
    ...(fromIzipark && place.availabilityReportedAt && host
      ? {
          availabilityReport: {
            ...(place.availability === "host_reported" &&
            place.availableSpaces != null
              ? { availableSpaces: place.availableSpaces }
              : {}),
            reportedAt: place.availabilityReportedAt,
            capacity: host.capacity,
            fresh: isAvailabilityReportFresh(
              place.availability,
              place.availabilityReportedAt,
            ),
          },
        }
      : {}),
    ...(fromIzipark && host
      ? {
          hostDetails: {
            capacity: String(host.capacity),
            schedule: host.schedule,
            hourlyRate:
              host.hourlyRateArs == null ? "" : String(host.hourlyRateArs),
            weeklyRate:
              host.weeklyRateArs == null ? "" : String(host.weeklyRateArs),
            covered: host.covered,
            maxVehicleLengthCm: host.maxVehicleLengthCm ?? null,
            maxVehicleWidthCm: host.maxVehicleWidthCm ?? null,
            maxVehicleHeightCm: host.maxVehicleHeightCm ?? null,
            accessRules: host.accessRules,
            restrictions: host.restrictions,
            description: host.description,
          },
        }
      : {}),
  };
}

async function postMaps<T>(
  path: string,
  body: object,
  signal?: AbortSignal,
): Promise<T> {
  if (!apiUrl) throw new Error("La API de Izipark no está configurada.");
  const response = await fetch(`${apiUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  const payload = (await response.json()) as
    T | { error?: { message?: string } };
  if (
    !response.ok ||
    (typeof payload === "object" && payload !== null && "error" in payload)
  ) {
    const message =
      typeof payload === "object" && payload !== null && "error" in payload
        ? payload.error?.message
        : undefined;
    throw new Error(
      message ?? "No se pudo completar la búsqueda en Google Maps.",
    );
  }
  return payload as T;
}
