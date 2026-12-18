export type HealthStatus = "ok";

export interface HealthResponse {
  service: "izipark-api";
  status: HealthStatus;
}

export type MapsTravelMode = "DRIVE" | "WALK";

export interface MapsCoordinate {
  latitude: number;
  longitude: number;
}

export interface MapsRouteRequest {
  origin: MapsCoordinate;
  destination: MapsCoordinate;
  travelMode: MapsTravelMode;
  trafficAware?: boolean;
}

export interface MapsRouteResponse {
  provider: "google_routes";
  travelMode: MapsTravelMode;
  distanceMeters: number;
  durationSeconds: number;
  /** Baseline without current traffic, returned only for traffic-aware driving routes. */
  staticDurationSeconds?: number;
  /** Difference between traffic-aware and static duration; never a parking-availability measure. */
  trafficDelaySeconds?: number;
  trafficAware?: boolean;
  coordinates: MapsCoordinate[];
  retrievedAt: IsoDateTime;
}

export interface MapsPlacesAutocompleteRequest {
  input: string;
  sessionToken: string;
  locationBias?: MapsCoordinate;
}

export interface MapsPlaceSuggestion {
  placeId: string;
  name: string;
  address: string;
}

export interface MapsPlacesAutocompleteResponse {
  provider: "google_places";
  suggestions: MapsPlaceSuggestion[];
  retrievedAt: IsoDateTime;
}

export interface MapsPlaceResolveRequest {
  placeId: string;
  sessionToken: string;
}

export interface MapsPlaceResolution {
  provider: "google_places";
  placeId: string;
  name: string;
  address: string;
  location: MapsCoordinate;
}

export type MapsParkingDifficulty =
  "PLENTY" | "SOMEWHAT_DIFFICULT" | "DIFFICULT" | "AVAILABILITY_UNSPECIFIED";

export interface MapsDestinationParkingInsightRequest {
  placeId: string;
}

export interface MapsDestinationParkingInsightResponse {
  provider: "google_geocoding_v4alpha";
  status: "available" | "no_data" | "disabled";
  availability: MapsParkingDifficulty;
  retrievedAt: IsoDateTime;
}

export interface MapsParkingNearbyRequest {
  location: MapsCoordinate;
  radiusMeters?: number;
  maxResultCount?: number;
}

export interface MapsNearbyParkingPlace {
  placeId: string;
  name: string;
  address: string;
  location: MapsCoordinate;
  walkingDistanceMeters?: number;
  walkingDurationSeconds?: number;
  straightLineDistanceMeters?: number;
  distanceSource: "walking_route" | "straight_line";
  availability: "unverified" | "host_reported";
  availableSpaces?: number | null;
  availabilityReportedAt?: IsoDateTime | null;
  source: "google_places" | "izipark_host";
  garageType?: "private" | "traditional";
  listingMode?: "reservable" | "informational";
  hourlyRateArs?: number | null;
  pricingVerification?: "host_reported";
  hostDetails?: {
    capacity: number;
    covered: "covered" | "open";
    maxVehicleLengthCm?: number | null;
    maxVehicleWidthCm?: number | null;
    maxVehicleHeightCm?: number | null;
    schedule: string;
    hourlyRateArs: number | null;
    weeklyRateArs: number | null;
    accessRules: string;
    restrictions: string;
    description: string;
  };
  covered?: "covered" | "open";
  capacity?: number;
  schedule?: string;
  weeklyRateArs?: number | null;
  accessRules?: string;
  restrictions?: string;
  description?: string;
}

export interface MapsParkingNearbyResponse {
  provider: "google_places_and_routes";
  walkingLimitSeconds: 600;
  routeStatus: "measured" | "unavailable" | "no_places";
  places: MapsNearbyParkingPlace[];
  retrievedAt: IsoDateTime;
}

export type AccountMovementKind =
  "garage_visit" | "copilot_conversation" | "parked_location";

export interface AccountMovement {
  id: string;
  kind: AccountMovementKind;
  referenceId: string;
  title: string;
  summary: string;
  details: Record<string, unknown>;
  createdAt: IsoDateTime;
  expiresAt: IsoDateTime;
}

export interface AccountMovementsResponse {
  movements: AccountMovement[];
}

export interface CopilotConversationMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: IsoDateTime;
  optionIds?: string[];
  hostTask?: {
    label: string;
    route: "HostHome" | "HostSetup" | "HostPayouts";
  };
}

export interface CopilotConversationContext {
  destinationId?: string;
  optionIds?: string[];
  hostMode?: boolean;
}

export interface SaveCopilotConversationRequest {
  conversationId: string;
  title: string;
  messages: CopilotConversationMessage[];
  context?: CopilotConversationContext;
}

export interface SaveParkedLocationRequest {
  spaceId: string;
  title: string;
  address: string;
  destinationId: string;
  parkingKind: ParkingSupplyKind;
  source: "openstreetmap" | "approved_catalog";
  osmElement?: { type: "node" | "way"; id: string };
}

export interface SavedParkedLocation {
  locationId: string;
  spaceId: string;
  title: string;
  address: string;
  destinationId: string;
  source: "openstreetmap" | "approved_catalog";
  osmElement?: { type: "node" | "way"; id: string };
  savedAt: IsoDateTime;
  expiresAt: IsoDateTime;
}

export interface SavedParkedLocationResponse {
  location: SavedParkedLocation | null;
}

export interface CopilotParkingCatalogItem {
  id: string;
  name: string;
  address: string;
  locality: string;
  referenceDestinationId: string;
  destinationDistanceMeters: number;
  garageType: "private" | "traditional";
  covered: "covered" | "open";
  maxVehicleLengthCm: number | null;
  maxVehicleWidthCm: number | null;
  maxVehicleHeightCm: number | null;
  dimensionsSource: "host_reported" | "unverified";
  capacity: number;
  schedule: string;
  hourlyRateArs: number | null;
  weeklyRateArs: number | null;
  accessRules: string;
  restrictions: string;
  description: string;
  listingMode: "reservable" | "informational";
  source: "host_submission";
  publicationVerification: "approved_for_publication";
  availabilityStatus: "unverified" | "host_reported";
  pricingVerification: "host_reported";
  updatedAt: IsoDateTime;
  location?: MapsCoordinate | null;
  availableSpaces?: number | null;
  availabilityUpdatedAt?: IsoDateTime | null;
}

export interface CopilotParkingCatalogResponse {
  source: "supabase_copilot_parking_catalog";
  retrievedAt: IsoDateTime;
  results: CopilotParkingCatalogItem[];
}

export interface CopilotAnswerRequest {
  messages: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  context?: {
    destinationId?: string;
    destinationName?: string;
    optionIds?: string[];
    hostMode?: boolean;
    /** Used by the API for Google Maps location bias; never forwarded to Gemini. */
    deviceLocation?: MapsCoordinate;
  };
}

export interface CopilotParkingSearchResult {
  destination: MapsPlaceResolution;
  parking: MapsNearbyParkingPlace[];
  retrievedAt: IsoDateTime;
}

export interface CopilotAnswerResponse {
  answer: string;
  provider: "gemini" | "deterministic";
  model: string;
  retrievedAt: IsoDateTime;
  parkingSearch?: CopilotParkingSearchResult;
}

export type ParkingSupplyKind =
  "private_space" | "traditional_parking" | "street_recommendation";

export interface ParkingOptionSummary {
  id: string;
  kind: ParkingSupplyKind;
  title: string;
  destinationDistanceMeters: number;
}

/** ISO-8601 date-time with an explicit UTC offset or Z suffix. */
export type IsoDateTime = string;

export type AvailabilityStatus = "available" | "unavailable" | "unverified";

/** Availability reports are considered current for ten minutes across API and clients. */
export const HOST_AVAILABILITY_MAX_AGE_MS = 10 * 60 * 1_000;

export function isAvailabilityReportFresh(
  status: "unverified" | "host_reported" | null | undefined,
  updatedAt: string | null | undefined,
  now = Date.now(),
): boolean {
  if (status !== "host_reported" || !updatedAt) return false;
  const timestamp = Date.parse(updatedAt);
  const ageMs = now - timestamp;
  return (
    Number.isFinite(timestamp) &&
    ageMs >= 0 &&
    ageMs <= HOST_AVAILABILITY_MAX_AGE_MS
  );
}

export interface AvailabilityResponse {
  spaceId: string;
  availability: AvailabilityStatus;
  checkedAt: IsoDateTime;
  scheduleTimeZone: string;
  ruleVersion: string;
}

export type ReservationVehicleSelection =
  | { kind: "saved"; vehicleId: string }
  | { kind: "third_party"; model: string; plate: string };

export interface QuoteRequest {
  spaceId: string;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  vehicle: ReservationVehicleSelection;
}

export type SimulatedQuoteComponent =
  | {
      kind: "charge";
      code: string;
      label: string;
      amountMinor: number;
      currency: string;
    }
  | { kind: "hours_coverage"; code: string; label: string; hours: number }
  | { kind: "information"; code: string; label: string };

export interface QuoteResponse {
  quoteId: string;
  spaceId: string;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  vehicle: ReservationVehicleSelection;
  simulated: true;
  ruleVersion: string;
  components: SimulatedQuoteComponent[];
  displayNotice: "Simulación — no se realizará un cobro";
}

export interface CreateHoldRequest {
  quoteId: string;
  vehicle: ReservationVehicleSelection;
  acceptedQuoteVersion: string;
}

export type HoldStatus = "held" | "expired" | "cancelled" | "simulated_paid";

export interface HoldResponse {
  holdId: string;
  status: HoldStatus;
  simulated: true;
  availability: "unverified";
  createdAt: IsoDateTime;
  expiresAt: IsoDateTime;
  quote: QuoteResponse;
}

export interface DemoPaymentRequest {
  paymentMethodId: string;
}

export interface DemoPaymentResponse {
  paymentId: string;
  bookingId: string;
  holdId: string;
  paymentMethodId: string;
  status: "simulated_approved";
  simulated: true;
  availability: "unverified";
  paidAt: IsoDateTime;
  amountMinor: number;
  currency: "ARS";
  quote: QuoteResponse;
}

export interface CompleteDemoStayResponse {
  bookingId: string;
  status: "completed";
  completedAt: IsoDateTime;
  simulated: true;
}

export type DemoStayActivity = "active" | "upcoming";

export interface DemoStaySummary {
  bookingId: string;
  spaceId: string;
  title: string;
  address: string;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  activity: DemoStayActivity;
  simulated: true;
  availability: "unverified";
}

export interface DemoCurrentStayResponse {
  stay: DemoStaySummary | null;
}

export interface DemoExtensionQuoteRequest {
  endsAt: IsoDateTime;
}

export interface DemoExtensionQuoteResponse {
  bookingId: string;
  quote: QuoteResponse;
  currentEndsAt: IsoDateTime;
}

export interface ConfirmDemoExtensionRequest {
  quoteId: string;
  acceptedQuoteVersion: string;
  paymentMethodId: string;
}

export interface ConfirmDemoExtensionResponse {
  bookingId: string;
  spaceId: string;
  previousEndsAt: IsoDateTime;
  endsAt: IsoDateTime;
  paymentMethodId: string;
  extensionAmountMinor: number;
  status: "simulated_approved";
  simulated: true;
  availability: "unverified";
}

export interface CreateParkingReviewRequest {
  stars: number;
  comment?: string;
}

export interface ParkingReviewItem {
  reviewId: string;
  bookingId: string;
  stars: number;
  comment: string;
  createdAt: IsoDateTime;
  verifiedStay: true;
}

export interface ParkingRatingSummaryResponse {
  spaceId: string;
  average: number | null;
  count: number;
  reviews: ParkingReviewItem[];
}

export type PaymentStatus =
  "pending" | "approved" | "rejected" | "cancelled" | "reconciliation_required";

export type BookingStatus =
  "not_created" | "confirmed" | "cancelled" | "active" | "completed";

export interface CreateCheckoutRequest {
  paymentMethodId?: string;
}

export type CheckoutLaunch =
  | { kind: "external_url"; url: string }
  | { kind: "native_sdk"; reference: string };

export interface CreateCheckoutResponse {
  holdId: string;
  paymentId: string;
  provider: "mercado_pago";
  status: PaymentStatus;
  expiresAt: IsoDateTime;
  launch: CheckoutLaunch;
}

export interface BookingResponse {
  bookingId: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  spaceId: string;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  vehicle: ReservationVehicleSelection;
  quote: QuoteResponse;
  createdAt: IsoDateTime;
}

export interface PaymentMethodSummary {
  id: string;
  brand: string;
  lastFour: string;
  isDefault: boolean;
  status: "active" | "unavailable";
  expirationMonth?: number;
  expirationYear?: number;
}

export interface PaymentMethodsResponse {
  methods: PaymentMethodSummary[];
}

export interface PaymentMethodSetupResponse {
  provider: "mercado_pago";
  launch: CheckoutLaunch;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    correlationId: string;
  };
}

export type BookingApiErrorCode =
  | "INVALID_INTERVAL"
  | "AUTH_REQUIRED"
  | "RESOURCE_FORBIDDEN"
  | "SPACE_NOT_FOUND"
  | "SPACE_NOT_BOOKABLE"
  | "QUOTE_NOT_FOUND"
  | "QUOTE_RULES_UNCONFIGURED"
  | "SPACE_UNAVAILABLE"
  | "PLATE_CONFLICT"
  | "QUOTE_EXPIRED"
  | "QUOTE_CHANGED"
  | "HOLD_EXPIRED"
  | "INVALID_VEHICLE"
  | "INVALID_THIRD_PARTY_VEHICLE"
  | "AVAILABILITY_UNVERIFIED"
  | "PAYMENT_STATUS_UNKNOWN"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "HOLD_NOT_FOUND";
