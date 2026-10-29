export type HealthStatus = "ok";

export interface HealthResponse {
  service: "izipark-api";
  status: HealthStatus;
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
