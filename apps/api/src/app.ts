import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import type {
  ApiErrorResponse,
  AccountMovement,
  AccountMovementsResponse,
  SaveParkedLocationRequest,
  SavedParkedLocation,
  SavedParkedLocationResponse,
  SaveCopilotConversationRequest,
  CopilotParkingCatalogItem,
  CopilotParkingCatalogResponse,
  CopilotAnswerRequest,
  CopilotAnswerResponse,
  AvailabilityResponse,
  CreateHoldRequest,
  CreateParkingReviewRequest,
  CompleteDemoStayResponse,
  ConfirmDemoExtensionRequest,
  ConfirmDemoExtensionResponse,
  DemoCurrentStayResponse,
  DemoExtensionQuoteRequest,
  DemoExtensionQuoteResponse,
  DemoStaySummary,
  DemoPaymentRequest,
  DemoPaymentResponse,
  HealthResponse,
  HoldResponse,
  QuoteResponse,
  QuoteRequest,
  MapsRouteRequest,
  MapsRouteResponse,
  MapsPlacesAutocompleteRequest,
  MapsPlacesAutocompleteResponse,
  MapsDestinationParkingInsightRequest,
  MapsDestinationParkingInsightResponse,
  MapsPlaceResolveRequest,
  MapsPlaceResolution,
  MapsParkingNearbyRequest,
  MapsParkingNearbyResponse,
  ParkingRatingSummaryResponse,
  ParkingReviewItem,
} from "@izipark/contracts";
import { isAvailabilityReportFresh } from "@izipark/contracts";
import { sendApiError } from "./http/apiError.js";
import { registerMapsRoutes } from "./routes/maps.js";
import { registerCopilotRoutes } from "./routes/copilot.js";
import { registerCatalogRoutes } from "./routes/catalog.js";
import { registerAccountRoutes } from "./routes/account.js";
import { registerBookingRoutes } from "./routes/bookings.js";
import { getSupabaseRestConfig } from "./repositories/supabaseRest.js";
import {
  allowApiRequest,
  RateLimitStorageUnavailable,
} from "./platform/rateLimiter.js";
import {
  recordApiResponse,
  recordAvailabilityFreshness,
  recordProviderRequest,
} from "./platform/telemetry.js";
import {
  createDemoQuote,
  demoPricingConfig,
  getDemoParkingRule,
  isWithinDemoAccessWindow,
} from "./booking/demoPricing.js";

interface SupabaseUser {
  id: string;
}

interface AuthenticatedUser {
  user: SupabaseUser;
  accessToken: string;
}

export interface StoredQuote {
  userId: string;
  quote: QuoteResponse;
}

export interface DemoHold {
  holdId: string;
  userId: string;
  quote: QuoteResponse;
  plate: string;
  idempotencyKey: string;
  createdAt: string;
  expiresAt: string;
  status: "held" | "cancelled" | "simulated_paid";
  demoPayment?: DemoPaymentResponse;
}

export interface DemoStay {
  bookingId: string;
  userId: string;
  spaceId: string;
  quote: QuoteResponse;
  status: "confirmed" | "completed";
  createdAt: string;
  completedAt?: string;
}

interface SupabaseDemoBookingRow {
  booking_id: string;
  user_id: string;
  space_id: string;
  starts_at: string;
  ends_at: string;
  quote: QuoteResponse;
  status: "confirmed" | "completed";
  created_at: string;
  completed_at: string | null;
}

export interface StoredExtensionQuote {
  userId: string;
  bookingId: string;
  quote: QuoteResponse;
  previousEndsAt: string;
  result?: ConfirmDemoExtensionResponse;
}

export interface StoredParkingReview {
  userId: string;
  review: ParkingReviewItem;
}

const DEMO_HOLD_DURATION_MS = 3 * 60 * 1000;

export async function authenticateSupabase(
  authorization: string | undefined,
): Promise<
  | { ok: true; value: AuthenticatedUser }
  | { ok: false; statusCode: 401 | 503; code: string; message: string }
> {
  if (!authorization?.startsWith("Bearer ")) {
    return {
      ok: false,
      statusCode: 401,
      code: "AUTH_REQUIRED",
      message: "Iniciá sesión para solicitar una cotización.",
    };
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    return {
      ok: false,
      statusCode: 503,
      code: "AUTH_SERVICE_UNAVAILABLE",
      message: "La autenticación de la API todavía no está configurada.",
    };
  }

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`,
      {
        headers: {
          apikey: publishableKey,
          authorization,
        },
      },
    );

    if (!response.ok) {
      return {
        ok: false,
        statusCode: 401,
        code: "AUTH_REQUIRED",
        message: "La sesión venció. Iniciá sesión de nuevo.",
      };
    }

    const user = (await response.json()) as { id?: unknown };

    if (typeof user.id !== "string" || !user.id) {
      return {
        ok: false,
        statusCode: 401,
        code: "AUTH_REQUIRED",
        message: "No pudimos validar la sesión.",
      };
    }

    return {
      ok: true,
      value: {
        user: { id: user.id },
        accessToken: authorization.slice("Bearer ".length),
      },
    };
  } catch {
    return {
      ok: false,
      statusCode: 503,
      code: "AUTH_SERVICE_UNAVAILABLE",
      message: "No pudimos consultar el servicio de autenticación.",
    };
  }
}

export async function getOwnedSavedVehiclePlate(
  vehicleId: string,
  accessToken: string,
): Promise<string | null | undefined> {
  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    return undefined;
  }

  try {
    const url = new URL(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/vehicles`);
    url.searchParams.set("select", "id,plate");
    url.searchParams.set("id", `eq.${vehicleId}`);
    url.searchParams.set("limit", "1");

    const response = await fetch(url, {
      headers: {
        apikey: publishableKey,
        authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      return undefined;
    }

    const vehicles = (await response.json()) as Array<{
      id?: unknown;
      plate?: unknown;
    }>;
    if (vehicles.length === 0) return null;
    const plate = vehicles[0]?.plate;
    return typeof plate === "string" && plate.trim() ? plate : undefined;
  } catch {
    return undefined;
  }
}

interface SupabaseMovementRow {
  id: string;
  kind: AccountMovement["kind"];
  reference_id: string;
  title: string;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
  expires_at: string;
}

export async function saveVisitMovement(
  authentication: AuthenticatedUser,
  input: {
    bookingId: string;
    title: string;
    spaceId: string;
    stars: number;
    reviewId: string;
  },
): Promise<boolean> {
  const config = getSupabaseRestConfig();
  if (!config) return false;
  try {
    const response = await fetch(
      `${config.baseUrl}/account_movements?on_conflict=user_id,kind,reference_id`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          authorization: `Bearer ${authentication.accessToken}`,
          "content-type": "application/json",
          prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({
          user_id: authentication.user.id,
          kind: "garage_visit",
          reference_id: input.bookingId,
          title: input.title,
          summary: `Estadía completada · ${input.stars}/5 estrellas`,
          details: {
            spaceId: input.spaceId,
            stars: input.stars,
            reviewId: input.reviewId,
            verifiedStay: true,
          },
        }),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

const knownOsmParkingLocations: Record<
  string,
  {
    type: "node" | "way";
    id: string;
    title: string;
    address: string;
    destinationId: string;
  }
> = {
  "osm-parking-corrientes": {
    type: "node",
    id: "5810155053",
    title: "Parking Corrientes",
    address: "Corrientes · Rosario",
    destinationId: "monumento-bandera",
  },
  "osm-paraguay-parking": {
    type: "way",
    id: "276767014",
    title: "Paraguay Parking",
    address: "Rosario, Santa Fe",
    destinationId: "monumento-bandera",
  },
  "osm-cartamarca": {
    type: "node",
    id: "5355902916",
    title: "Estacionamiento Cartamarca",
    address: "Catamarca · Rosario",
    destinationId: "riomio",
  },
  "osm-pellegrini-parking": {
    type: "way",
    id: "397523696",
    title: "Pellegrini Parking",
    address: "Rosario, Santa Fe",
    destinationId: "estadio-marcelo-bielsa",
  },
  "osm-virasoro": {
    type: "node",
    id: "11071228605",
    title: "Estacionamiento en Virasoro",
    address: "Virasoro · Rosario",
    destinationId: "estadio-marcelo-bielsa",
  },
};

const knownDestinationIds = new Set([
  "monumento-bandera",
  "estadio-marcelo-bielsa",
  "riomio",
]);

export async function validateParkedLocationSource(
  request: SaveParkedLocationRequest,
): Promise<boolean | undefined> {
  if (
    request.parkingKind === "private_space" ||
    !knownDestinationIds.has(request.destinationId)
  ) {
    return false;
  }
  if (request.source === "openstreetmap") {
    const expected = knownOsmParkingLocations[request.spaceId];
    return Boolean(
      expected &&
      request.parkingKind === "traditional_parking" &&
      request.title === expected.title &&
      request.address === expected.address &&
      request.destinationId === expected.destinationId &&
      request.osmElement?.type === expected.type &&
      request.osmElement.id === expected.id,
    );
  }
  if (request.source !== "approved_catalog" || request.osmElement) return false;

  const config = getSupabaseRestConfig();
  if (!config) return undefined;
  try {
    const url = new URL(`${config.baseUrl}/copilot_parking_catalog`);
    url.searchParams.set(
      "select",
      "id,listing_mode,garage_type,garage_name,address,locality,reference_destination_id",
    );
    url.searchParams.set("id", `eq.${request.spaceId}`);
    url.searchParams.set("listing_mode", "eq.informational");
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: { apikey: config.publishableKey },
    });
    if (!response.ok) return undefined;
    const rows = (await response.json()) as Array<{
      id: string;
      listing_mode: string;
      garage_type: string;
      garage_name: string;
      address: string;
      locality: string;
      reference_destination_id: string;
    }>;
    const row = rows[0];
    if (!row) return false;
    return (
      row.id === request.spaceId &&
      row.listing_mode === "informational" &&
      row.garage_type === "traditional" &&
      row.reference_destination_id === request.destinationId &&
      row.garage_name === request.title &&
      `${row.address} · ${row.locality}` === request.address
    );
  } catch {
    return undefined;
  }
}

export async function saveParkedLocationMovement(
  authentication: AuthenticatedUser,
  request: SaveParkedLocationRequest,
): Promise<SavedParkedLocation | undefined> {
  const config = getSupabaseRestConfig();
  if (!config) return undefined;
  const now = new Date();
  const savedAt = now.toISOString();
  const expiresAt = oneCalendarMonthFrom(now).toISOString();
  const locationId = randomUUID();
  const location: SavedParkedLocation = {
    locationId,
    spaceId: request.spaceId,
    title: redactSensitiveText(request.title).slice(0, 160),
    address: redactSensitiveText(request.address).slice(0, 240),
    destinationId: request.destinationId,
    source: request.source,
    ...(request.osmElement ? { osmElement: request.osmElement } : {}),
    savedAt,
    expiresAt,
  };
  try {
    const response = await fetch(`${config.baseUrl}/account_movements`, {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${authentication.accessToken}`,
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({
        user_id: authentication.user.id,
        kind: "parked_location",
        reference_id: locationId,
        title: location.title,
        summary: `Auto estacionado cerca de ${location.address}`.slice(0, 500),
        details: {
          spaceId: location.spaceId,
          address: location.address,
          destinationId: location.destinationId,
          source: location.source,
          ...(location.osmElement ? { osmElement: location.osmElement } : {}),
        },
        expires_at: expiresAt,
      }),
    });
    return response.ok ? location : undefined;
  } catch {
    return undefined;
  }
}

export async function loadLatestParkedLocation(
  authentication: AuthenticatedUser,
): Promise<SavedParkedLocation | null | undefined> {
  const config = getSupabaseRestConfig();
  if (!config) return undefined;
  try {
    const url = new URL(`${config.baseUrl}/account_movements`);
    url.searchParams.set(
      "select",
      "reference_id,title,created_at,expires_at,details",
    );
    url.searchParams.set("user_id", `eq.${authentication.user.id}`);
    url.searchParams.set("kind", "eq.parked_location");
    url.searchParams.set("expires_at", `gt.${new Date().toISOString()}`);
    url.searchParams.set("order", "created_at.desc");
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${authentication.accessToken}`,
      },
    });
    if (!response.ok) return undefined;
    const rows = (await response.json()) as Array<{
      reference_id: string;
      title: string;
      created_at: string;
      expires_at: string;
      details: Record<string, unknown>;
    }>;
    const row = rows[0];
    if (
      !row ||
      typeof row.details.spaceId !== "string" ||
      typeof row.details.address !== "string" ||
      typeof row.details.destinationId !== "string" ||
      (row.details.source !== "openstreetmap" &&
        row.details.source !== "approved_catalog")
    ) {
      return null;
    }
    const osmElement = row.details.osmElement;
    const validOsmElement: SavedParkedLocation["osmElement"] =
      typeof osmElement === "object" &&
      osmElement !== null &&
      "type" in osmElement &&
      (osmElement.type === "node" || osmElement.type === "way") &&
      "id" in osmElement &&
      typeof osmElement.id === "string"
        ? { type: osmElement.type, id: osmElement.id }
        : undefined;
    return {
      locationId: row.reference_id,
      spaceId: row.details.spaceId,
      title: row.title,
      address: row.details.address,
      destinationId: row.details.destinationId,
      source: row.details.source,
      ...(validOsmElement ? { osmElement: validOsmElement } : {}),
      savedAt: row.created_at,
      expiresAt: row.expires_at,
    };
  } catch {
    return undefined;
  }
}

export function redactSensitiveText(value: string): string {
  return value
    .replace(
      /\b(CBU|CVU)\s*(?:n[roº°.]?\s*)?[:#-]?\s*\d[\d\s-]{18,24}\b/gi,
      "$1 [oculto]",
    )
    .replace(/\b\d{22}\b/g, "[CBU/CVU oculto]")
    .replace(/\bDNI\s*(?:n[roº°.]?\s*)?[:#-]?\s*\d{7,8}\b/gi, "DNI [oculto]")
    .replace(
      /\b(?:CVV|CVC|código de seguridad)\s*[:#-]?\s*\d{3,4}\b/gi,
      "código [oculto]",
    )
    .replace(/(?:\b\d[ -]?){13,19}\b/g, "[tarjeta oculta]")
    .replace(
      /\b(?:[A-Z]{2}\s?\d{3}\s?[A-Z]{2}|[A-Z]{3}\s?\d{3})\b/gi,
      "[patente oculta]",
    )
    .replace(/\b\d{7,8}\b/g, "[identificador oculto]")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "[fecha personal oculta]")
    .replace(
      /-?\d{1,3}\.\d{4,}\s*[,;]\s*-?\d{1,3}\.\d{4,}/g,
      "[coordenadas ocultas]",
    )
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email oculto]")
    .replace(/\+?\d[\d ()-]{7,}\d/g, "[teléfono oculto]");
}

interface CopilotCatalogRow {
  id: string;
  garage_name: string;
  address: string;
  locality: string;
  reference_destination_id: string;
  destination_distance_meters: number;
  latitude: number | null;
  longitude: number | null;
  garage_type: "private" | "traditional";
  covered: "covered" | "open";
  max_vehicle_length_cm: number | null;
  max_vehicle_width_cm: number | null;
  max_vehicle_height_cm: number | null;
  dimensions_source: "host_reported" | "unverified";
  capacity: number;
  schedule: string;
  hourly_rate_ars: number | null;
  weekly_rate_ars: number | null;
  access_rules: string;
  restrictions: string;
  description: string;
  listing_mode: "reservable" | "informational";
  source: "host_submission";
  publication_verification: "approved_for_publication";
  availability_status: "unverified" | "host_reported";
  pricing_verification: "host_reported";
  updated_at: string;
  available_spaces: number | null;
  availability_updated_at: string | null;
}

export async function loadCopilotCatalogForAnswer(
  limit = 30,
): Promise<CopilotParkingCatalogItem[]> {
  const config = getSupabaseRestConfig();
  if (!config) return [];
  try {
    const url = new URL(`${config.baseUrl}/copilot_parking_catalog`);
    url.searchParams.set(
      "select",
      "id,garage_name,address,locality,reference_destination_id,destination_distance_meters,garage_type,covered,capacity,schedule,hourly_rate_ars,weekly_rate_ars,access_rules,restrictions,description,listing_mode,source,publication_verification,availability_status,pricing_verification,updated_at,latitude,longitude,available_spaces,availability_updated_at,max_vehicle_length_cm,max_vehicle_width_cm,max_vehicle_height_cm,dimensions_source",
    );
    url.searchParams.set("order", "updated_at.desc");
    url.searchParams.set("limit", String(Math.min(1_000, Math.max(1, limit))));
    const response = await fetch(url, {
      headers: { apikey: config.publishableKey },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return [];
    const rows = (await response.json()) as CopilotCatalogRow[];
    recordAvailabilityFreshness({
      fresh: rows.filter((row) =>
        isAvailabilityReportFresh(
          row.availability_status,
          row.availability_updated_at,
        ),
      ).length,
      stale: rows.filter(
        (row) =>
          row.availability_status === "host_reported" &&
          !isAvailabilityReportFresh(
            row.availability_status,
            row.availability_updated_at,
          ),
      ).length,
      unreported: rows.filter(
        (row) => row.availability_status !== "host_reported",
      ).length,
    });
    return rows.map((row) => {
      const reportIsFresh = isAvailabilityReportFresh(
        row.availability_status,
        row.availability_updated_at,
      );
      return {
        id: row.id,
        name: redactSensitiveText(row.garage_name),
        address: redactSensitiveText(row.address),
        locality: redactSensitiveText(row.locality),
        referenceDestinationId: row.reference_destination_id,
        destinationDistanceMeters: row.destination_distance_meters,
        garageType: row.garage_type,
        covered: row.covered,
        maxVehicleLengthCm: row.max_vehicle_length_cm,
        maxVehicleWidthCm: row.max_vehicle_width_cm,
        maxVehicleHeightCm: row.max_vehicle_height_cm,
        dimensionsSource: row.dimensions_source,
        capacity: row.capacity,
        schedule: redactSensitiveText(row.schedule),
        hourlyRateArs: row.hourly_rate_ars,
        weeklyRateArs: row.weekly_rate_ars,
        accessRules: redactSensitiveText(row.access_rules),
        restrictions: redactSensitiveText(row.restrictions),
        description: redactSensitiveText(row.description),
        listingMode: row.listing_mode,
        source: row.source,
        publicationVerification: row.publication_verification,
        availabilityStatus: reportIsFresh ? "host_reported" : "unverified",
        pricingVerification: row.pricing_verification,
        updatedAt: row.updated_at,
        location:
          typeof row.latitude === "number" && typeof row.longitude === "number"
            ? { latitude: row.latitude, longitude: row.longitude }
            : null,
        availableSpaces: reportIsFresh ? row.available_spaces : null,
        availabilityUpdatedAt: row.availability_updated_at,
      };
    });
  } catch {
    return [];
  }
}

export function getCopilotSafeMessages(
  messages: CopilotAnswerRequest["messages"],
) {
  return messages
    .slice(-8)
    .filter(
      (message) =>
        !/\b(?:saldo|balance|DNI|tarjeta|CVV|CVC|CBU|CVU|patente|tel[eé]fono|email|correo|donde dej[eé] el auto|ubicaci[oó]n guardada|tu estad[ií]a activa|mi estad[ií]a|mi estancia|reserva activa|tu saldo|guardaste|seg[uú]n tus movimientos|mis movimientos|actividades|mis veh[ií]culos|mi veh[ií]culo|mis publicaciones|mis garages|mi garage|retiro|cobro)\b/i.test(
          message.content,
        ),
    )
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: redactSensitiveText(message.content).slice(0, 2_000) }],
    }));
}

export function distanceBetweenCoordinates(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const radians = (value: number) => (value * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return (
    6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
}

function oneCalendarMonthFrom(date: Date): Date {
  const result = new Date(date);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + 1);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDay));
  return result;
}

export async function saveCopilotConversation(
  authentication: AuthenticatedUser,
  request: SaveCopilotConversationRequest,
): Promise<boolean> {
  const config = getSupabaseRestConfig();
  if (!config) return false;
  try {
    const expiresAt = oneCalendarMonthFrom(new Date());
    const messages = request.messages.map((message) => ({
      ...message,
      content: redactSensitiveText(message.content),
    }));
    const firstUserMessage = messages.find(({ role }) => role === "user");
    const summary = (firstUserMessage?.content ?? "Conversación con Copilot")
      .replace(/\s+/g, " ")
      .slice(0, 500);
    const response = await fetch(
      `${config.baseUrl}/account_movements?on_conflict=user_id,kind,reference_id`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          authorization: `Bearer ${authentication.accessToken}`,
          "content-type": "application/json",
          prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({
          user_id: authentication.user.id,
          kind: "copilot_conversation",
          reference_id: request.conversationId,
          title: redactSensitiveText(request.title).slice(0, 160),
          summary,
          details: { messages, context: request.context ?? {} },
          expires_at: expiresAt.toISOString(),
        }),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function loadAccountMovements(
  authentication: AuthenticatedUser,
): Promise<AccountMovement[] | undefined> {
  const config = getSupabaseRestConfig();
  if (!config) return undefined;
  try {
    const headers = {
      apikey: config.publishableKey,
      authorization: `Bearer ${authentication.accessToken}`,
    };
    const expiredUrl = new URL(`${config.baseUrl}/account_movements`);
    expiredUrl.searchParams.set("user_id", `eq.${authentication.user.id}`);
    expiredUrl.searchParams.set(
      "expires_at",
      `lte.${new Date().toISOString()}`,
    );
    await fetch(expiredUrl, { method: "DELETE", headers });

    const url = new URL(`${config.baseUrl}/account_movements`);
    url.searchParams.set(
      "select",
      "id,kind,reference_id,title,summary,details,created_at,expires_at",
    );
    url.searchParams.set("user_id", `eq.${authentication.user.id}`);
    url.searchParams.set("expires_at", `gt.${new Date().toISOString()}`);
    url.searchParams.set("order", "created_at.desc");
    url.searchParams.set("limit", "100");
    const response = await fetch(url, { headers });
    if (!response.ok) return undefined;
    const rows = (await response.json()) as SupabaseMovementRow[];
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      referenceId: row.reference_id,
      title: row.title,
      summary: row.summary,
      details: row.details,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    }));
  } catch {
    return undefined;
  }
}

export async function loadDemoBookingRow(
  authentication: AuthenticatedUser,
  bookingId: string,
): Promise<SupabaseDemoBookingRow | null | undefined> {
  const config = getSupabaseRestConfig();
  if (!config) return undefined;
  try {
    const url = new URL(`${config.baseUrl}/demo_bookings`);
    url.searchParams.set(
      "select",
      "booking_id,user_id,space_id,starts_at,ends_at,quote,status,created_at,completed_at",
    );
    url.searchParams.set("booking_id", `eq.${bookingId}`);
    url.searchParams.set("user_id", `eq.${authentication.user.id}`);
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${authentication.accessToken}`,
      },
    });
    if (!response.ok) return undefined;
    const rows = (await response.json()) as SupabaseDemoBookingRow[];
    return rows[0] ?? null;
  } catch {
    return undefined;
  }
}

export async function registerDemoBooking(
  authentication: AuthenticatedUser,
  stay: DemoStay,
): Promise<boolean> {
  const config = getSupabaseRestConfig();
  if (!config) return false;
  try {
    const response = await fetch(
      `${config.baseUrl}/rpc/register_demo_booking`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          authorization: `Bearer ${authentication.accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          p_booking_id: stay.bookingId,
          p_space_id: stay.spaceId,
          p_starts_at: stay.quote.startsAt,
          p_ends_at: stay.quote.endsAt,
          p_quote: stay.quote,
        }),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function loadCurrentDemoBooking(
  authentication: AuthenticatedUser,
): Promise<SupabaseDemoBookingRow | null | undefined> {
  const config = getSupabaseRestConfig();
  if (!config) return undefined;
  try {
    const now = new Date().toISOString();
    const url = new URL(`${config.baseUrl}/demo_bookings`);
    url.searchParams.set(
      "select",
      "booking_id,user_id,space_id,starts_at,ends_at,quote,status,created_at,completed_at",
    );
    url.searchParams.set("user_id", `eq.${authentication.user.id}`);
    url.searchParams.set("status", "eq.confirmed");
    url.searchParams.set("starts_at", `lte.${now}`);
    url.searchParams.set("ends_at", `gt.${now}`);
    url.searchParams.set("order", "starts_at.desc");
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${authentication.accessToken}`,
      },
    });
    if (!response.ok) return undefined;
    const rows = (await response.json()) as SupabaseDemoBookingRow[];
    return rows[0] ?? null;
  } catch {
    return undefined;
  }
}

export async function updateDemoBookingExtension(
  authentication: AuthenticatedUser,
  bookingId: string,
  previousEndsAt: string,
  extensionQuote: QuoteResponse,
): Promise<boolean> {
  const config = getSupabaseRestConfig();
  if (!config) return false;
  try {
    const response = await fetch(`${config.baseUrl}/rpc/extend_demo_booking`, {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${authentication.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_booking_id: bookingId,
        p_expected_ends_at: previousEndsAt,
        p_new_ends_at: extensionQuote.endsAt,
        p_extension_quote: extensionQuote,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function completeStoredDemoBooking(
  authentication: AuthenticatedUser,
  bookingId: string,
): Promise<boolean> {
  const config = getSupabaseRestConfig();
  if (!config) return false;
  try {
    const response = await fetch(
      `${config.baseUrl}/rpc/complete_demo_booking`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          authorization: `Bearer ${authentication.accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ p_booking_id: bookingId }),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export function decodeGooglePolyline(encoded: string): Array<{
  latitude: number;
  longitude: number;
}> {
  const coordinates: Array<{ latitude: number; longitude: number }> = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    latitude += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    longitude += result & 1 ? ~(result >> 1) : result >> 1;

    coordinates.push({
      latitude: latitude / 1e5,
      longitude: longitude / 1e5,
    });
  }

  return coordinates;
}

export function buildApp() {
  const app = Fastify({ logger: false });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof RateLimitStorageUnavailable) {
      return sendApiError(
        reply,
        request.id,
        503,
        "RATE_LIMIT_STORE_UNAVAILABLE",
        "El servicio de protección de la API no está disponible temporalmente.",
        true,
      );
    }
    return reply.send(error);
  });
  app.addHook("onResponse", async (request, reply) =>
    recordApiResponse(request, reply),
  );
  const quotes = new Map<string, StoredQuote>();
  const holds = new Map<string, DemoHold>();
  const holdsByIdempotencyKey = new Map<string, string>();
  const stays = new Map<string, DemoStay>();
  const extensionQuotes = new Map<string, StoredExtensionQuote>();
  const reviewsBySpace = new Map<string, StoredParkingReview[]>();
  const parkingInsightCache = new Map<
    string,
    { expiresAt: number; response: MapsDestinationParkingInsightResponse }
  >();

  const holdResponse = (hold: DemoHold): HoldResponse => ({
    holdId: hold.holdId,
    status:
      hold.status === "simulated_paid"
        ? "simulated_paid"
        : hold.status === "cancelled"
          ? "cancelled"
          : Date.now() >= new Date(hold.expiresAt).getTime()
            ? "expired"
            : "held",
    simulated: true,
    availability: "unverified",
    createdAt: hold.createdAt,
    expiresAt: hold.expiresAt,
    quote: hold.quote,
  });

  app.get("/health", async (): Promise<HealthResponse> => ({
    service: "izipark-api",
    status: "ok",
  }));

  registerMapsRoutes(app, {
    parkingInsightCache,
    loadCopilotCatalogForAnswer,
    distanceBetweenCoordinates,
    decodeGooglePolyline,
  });
  registerCopilotRoutes(app, {
    authenticateSupabase,
    getCopilotSafeMessages,
    loadCopilotCatalogForAnswer,
    redactSensitiveText,
  });
  registerBookingRoutes(app, {
    quotes,
    holds,
    holdsByIdempotencyKey,
    stays,
    extensionQuotes,
    reviewsBySpace,
    demoHoldDurationMs: DEMO_HOLD_DURATION_MS,
    holdResponse,
    authenticateSupabase,
    completeStoredDemoBooking,
    getOwnedSavedVehiclePlate,
    loadCurrentDemoBooking,
    loadDemoBookingRow,
    registerDemoBooking,
    saveVisitMovement,
    updateDemoBookingExtension,
  });
  registerAccountRoutes(app, {
    authenticateSupabase,
    loadAccountMovements,
    loadLatestParkedLocation,
    saveCopilotConversation,
    saveParkedLocationMovement,
    validateParkedLocationSource,
  });
  registerCatalogRoutes(app, {
    redactSensitiveText,
    reviewsBySpace,
  });
  return app;
}
