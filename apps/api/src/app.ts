import { randomUUID } from "node:crypto";
import Fastify, { type FastifyReply } from "fastify";
import type {
  ApiErrorResponse,
  AvailabilityResponse,
  CreateHoldRequest,
  CreateParkingReviewRequest,
  CompleteDemoStayResponse,
  DemoPaymentRequest,
  DemoPaymentResponse,
  HealthResponse,
  HoldResponse,
  QuoteResponse,
  QuoteRequest,
  ParkingRatingSummaryResponse,
  ParkingReviewItem,
} from "@izipark/contracts";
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

interface StoredQuote {
  userId: string;
  quote: QuoteResponse;
}

interface DemoHold {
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

interface DemoStay {
  bookingId: string;
  userId: string;
  spaceId: string;
  quote: QuoteResponse;
  status: "confirmed" | "completed";
  createdAt: string;
  completedAt?: string;
}

interface StoredParkingReview {
  userId: string;
  review: ParkingReviewItem;
}

const DEMO_HOLD_DURATION_MS = 3 * 60 * 1000;

function sendApiError(
  reply: FastifyReply,
  requestId: string,
  statusCode: number,
  code: string,
  message: string,
  retryable = false,
) {
  const body: ApiErrorResponse = {
    error: { code, message, retryable, correlationId: requestId },
  };

  return reply.code(statusCode).send(body);
}

async function authenticateSupabase(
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

async function getOwnedSavedVehiclePlate(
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

export function buildApp() {
  const app = Fastify({ logger: false });
  const quotes = new Map<string, StoredQuote>();
  const holds = new Map<string, DemoHold>();
  const holdsByIdempotencyKey = new Map<string, string>();
  const stays = new Map<string, DemoStay>();
  const reviewsBySpace = new Map<string, StoredParkingReview[]>();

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

  app.get<{
    Params: { spaceId: string };
    Querystring: { startsAt?: string; endsAt?: string };
  }>("/v1/parking-spaces/:spaceId/availability", async (request, reply) => {
    const parking = getDemoParkingRule(request.params.spaceId);

    if (!parking) {
      return sendApiError(
        reply,
        request.id,
        404,
        "SPACE_NOT_FOUND",
        "No encontramos esta opción de estacionamiento.",
      );
    }

    if (!parking.bookable) {
      return sendApiError(
        reply,
        request.id,
        409,
        "SPACE_NOT_BOOKABLE",
        "Este estacionamiento es informativo y no admite reservas desde Izipark.",
      );
    }

    const { startsAt, endsAt } = request.query;

    if (
      !startsAt ||
      !endsAt ||
      !/(?:Z|[+-]\d{2}:\d{2})$/i.test(startsAt) ||
      !/(?:Z|[+-]\d{2}:\d{2})$/i.test(endsAt)
    ) {
      return sendApiError(
        reply,
        request.id,
        400,
        "INVALID_INTERVAL",
        "La fecha y hora deben incluir su zona horaria.",
      );
    }

    const start = new Date(startsAt);
    const end = new Date(endsAt);
    const durationMs = end.getTime() - start.getTime();

    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      start.getTime() <= Date.now() ||
      durationMs < 30 * 60 * 1000 ||
      durationMs > 7 * 24 * 60 * 60 * 1000 ||
      !isWithinDemoAccessWindow(startsAt, endsAt)
    ) {
      return sendApiError(
        reply,
        request.id,
        400,
        "INVALID_INTERVAL",
        "La entrada debe ser futura; la estadía debe durar entre 30 minutos y 7 días, con entrada y salida de 06:00 a 22:00 hora de Rosario.",
      );
    }

    // The demo has no owner-confirmed capacity/calendar. Never imply availability.
    const result: AvailabilityResponse = {
      spaceId: request.params.spaceId,
      availability: "unverified",
      checkedAt: new Date().toISOString(),
      scheduleTimeZone: demoPricingConfig.timeZone,
      ruleVersion: demoPricingConfig.ruleVersion,
    };

    return reply.code(200).send(result);
  });

  app.post<{ Body: QuoteRequest }>(
    "/v1/quotes",
    {
      schema: {
        body: {
          type: "object",
          required: ["spaceId", "startsAt", "endsAt", "vehicle"],
          additionalProperties: false,
          properties: {
            spaceId: { type: "string", minLength: 1 },
            startsAt: { type: "string", minLength: 1 },
            endsAt: { type: "string", minLength: 1 },
            vehicle: {
              oneOf: [
                {
                  type: "object",
                  required: ["kind", "vehicleId"],
                  additionalProperties: false,
                  properties: {
                    kind: { const: "saved" },
                    vehicleId: { type: "string", minLength: 1 },
                  },
                },
                {
                  type: "object",
                  required: ["kind", "model", "plate"],
                  additionalProperties: false,
                  properties: {
                    kind: { const: "third_party" },
                    model: { type: "string", minLength: 1, maxLength: 80 },
                    plate: { type: "string", minLength: 1, maxLength: 32 },
                  },
                },
              ],
            },
          },
        },
      },
    },
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );

      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }

      if (request.body.vehicle.kind === "saved") {
        const plate = await getOwnedSavedVehiclePlate(
          request.body.vehicle.vehicleId,
          authentication.value.accessToken,
        );

        if (plate === undefined) {
          return sendApiError(
            reply,
            request.id,
            503,
            "AVAILABILITY_UNVERIFIED",
            "No pudimos validar el vehículo. Volvé a intentarlo.",
            true,
          );
        }

        if (plate === null) {
          return sendApiError(
            reply,
            request.id,
            422,
            "INVALID_VEHICLE",
            "El vehículo no pertenece a tu cuenta o ya no está disponible.",
          );
        }
      }

      const result = createDemoQuote(request.body);

      if (!result.ok) {
        return sendApiError(
          reply,
          request.id,
          result.error.statusCode,
          result.error.code,
          result.error.message,
        );
      }

      quotes.set(result.quote.quoteId, {
        userId: authentication.value.user.id,
        quote: result.quote,
      });
      return reply.code(200).send(result.quote);
    },
  );

  app.post<{ Body: CreateHoldRequest }>(
    "/v1/holds",
    {
      schema: {
        body: {
          type: "object",
          required: ["quoteId", "vehicle", "acceptedQuoteVersion"],
          additionalProperties: false,
          properties: {
            quoteId: { type: "string", minLength: 1 },
            acceptedQuoteVersion: { type: "string", minLength: 1 },
            vehicle: {
              oneOf: [
                {
                  type: "object",
                  required: ["kind", "vehicleId"],
                  additionalProperties: false,
                  properties: {
                    kind: { const: "saved" },
                    vehicleId: { type: "string", minLength: 1 },
                  },
                },
                {
                  type: "object",
                  required: ["kind", "model", "plate"],
                  additionalProperties: false,
                  properties: {
                    kind: { const: "third_party" },
                    model: { type: "string", minLength: 1, maxLength: 80 },
                    plate: { type: "string", minLength: 1, maxLength: 32 },
                  },
                },
              ],
            },
          },
        },
      },
    },
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }

      const idempotencyHeader = request.headers["idempotency-key"];
      const idempotencyKey =
        typeof idempotencyHeader === "string"
          ? idempotencyHeader.trim()
          : undefined;
      if (!idempotencyKey || idempotencyKey.length > 128) {
        return sendApiError(
          reply,
          request.id,
          400,
          "IDEMPOTENCY_KEY_REQUIRED",
          "No pudimos iniciar el bloqueo. Volvé a intentarlo desde el resumen.",
        );
      }

      const compositeKey = `${authentication.value.user.id}:${idempotencyKey}`;
      const existingHoldId = holdsByIdempotencyKey.get(compositeKey);
      if (existingHoldId) {
        const existingHold = holds.get(existingHoldId);
        if (
          existingHold &&
          existingHold.userId === authentication.value.user.id &&
          existingHold.quote.quoteId === request.body.quoteId
        ) {
          return reply.code(200).send(holdResponse(existingHold));
        }
        return sendApiError(
          reply,
          request.id,
          409,
          "QUOTE_CHANGED",
          "Este intento ya se usó con otra cotización. Volvé a revisar el resumen.",
        );
      }

      const storedQuote = quotes.get(request.body.quoteId);
      if (!storedQuote || storedQuote.userId !== authentication.value.user.id) {
        return sendApiError(
          reply,
          request.id,
          404,
          "QUOTE_NOT_FOUND",
          "No encontramos esta cotización. Volvé a cotizar antes de continuar.",
        );
      }

      const quote = storedQuote.quote;
      const parking = getDemoParkingRule(quote.spaceId);
      if (!parking || !parking.bookable) {
        return sendApiError(
          reply,
          request.id,
          409,
          "SPACE_NOT_BOOKABLE",
          "Esta opción no admite reservas desde Izipark.",
        );
      }
      if (
        request.body.acceptedQuoteVersion !== quote.ruleVersion ||
        JSON.stringify(request.body.vehicle) !== JSON.stringify(quote.vehicle)
      ) {
        return sendApiError(
          reply,
          request.id,
          409,
          "QUOTE_CHANGED",
          "La cotización o el vehículo cambiaron. Revisá el resumen y cotizá otra vez.",
        );
      }

      let plate: string;
      if (quote.vehicle.kind === "saved") {
        const savedPlate = await getOwnedSavedVehiclePlate(
          quote.vehicle.vehicleId,
          authentication.value.accessToken,
        );
        if (savedPlate === undefined) {
          return sendApiError(
            reply,
            request.id,
            503,
            "AVAILABILITY_UNVERIFIED",
            "No pudimos volver a validar el vehículo. Volvé a intentarlo.",
            true,
          );
        }
        if (savedPlate === null) {
          return sendApiError(
            reply,
            request.id,
            422,
            "INVALID_VEHICLE",
            "El vehículo ya no pertenece a tu cuenta o no está disponible.",
          );
        }
        plate = savedPlate.toUpperCase().replace(/[\s-]/g, "");
      } else {
        plate = quote.vehicle.plate.toUpperCase().replace(/[\s-]/g, "");
      }

      const start = new Date(quote.startsAt).getTime();
      const end = new Date(quote.endsAt).getTime();
      const now = Date.now();
      const conflictingHold = [...holds.values()].find((candidate) => {
        const candidateStart = new Date(candidate.quote.startsAt).getTime();
        const candidateEnd = new Date(candidate.quote.endsAt).getTime();
        const active =
          candidate.status === "held" &&
          now < new Date(candidate.expiresAt).getTime();
        const sameSpace = candidate.quote.spaceId === quote.spaceId;
        const samePlate = candidate.plate === plate;
        const overlaps = start < candidateEnd && candidateStart < end;
        return active && overlaps && (sameSpace || samePlate);
      });

      if (conflictingHold) {
        const samePlate = conflictingHold.plate === plate;
        return sendApiError(
          reply,
          request.id,
          409,
          samePlate ? "PLATE_CONFLICT" : "SPACE_UNAVAILABLE",
          samePlate
            ? "Esta patente ya tiene otro bloqueo de demostración para un horario que se cruza."
            : "Ya existe un bloqueo de demostración para esta cochera y horario.",
        );
      }

      const createdAt = new Date(now).toISOString();
      const hold: DemoHold = {
        holdId: randomUUID(),
        userId: authentication.value.user.id,
        quote,
        plate,
        idempotencyKey: compositeKey,
        createdAt,
        expiresAt: new Date(now + DEMO_HOLD_DURATION_MS).toISOString(),
        status: "held",
      };
      holds.set(hold.holdId, hold);
      holdsByIdempotencyKey.set(compositeKey, hold.holdId);

      return reply.code(201).send(holdResponse(hold));
    },
  );

  app.get<{ Params: { holdId: string } }>(
    "/v1/holds/:holdId",
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }

      const hold = holds.get(request.params.holdId);
      if (!hold || hold.userId !== authentication.value.user.id) {
        return sendApiError(
          reply,
          request.id,
          404,
          "HOLD_NOT_FOUND",
          "No encontramos este bloqueo de demostración.",
        );
      }
      return reply.send(holdResponse(hold));
    },
  );

  app.delete<{ Params: { holdId: string } }>(
    "/v1/holds/:holdId",
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }

      const hold = holds.get(request.params.holdId);
      if (!hold || hold.userId !== authentication.value.user.id) {
        return sendApiError(
          reply,
          request.id,
          404,
          "HOLD_NOT_FOUND",
          "No encontramos este bloqueo de demostración.",
        );
      }
      if (
        hold.status === "held" &&
        Date.now() < new Date(hold.expiresAt).getTime()
      ) {
        hold.status = "cancelled";
      }
      return reply.send(holdResponse(hold));
    },
  );

  app.post<{
    Params: { holdId: string };
    Body: DemoPaymentRequest;
  }>(
    "/v1/holds/:holdId/demo-payment",
    {
      schema: {
        body: {
          type: "object",
          required: ["paymentMethodId"],
          additionalProperties: false,
          properties: { paymentMethodId: { type: "string", minLength: 1 } },
        },
      },
    },
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }

      const hold = holds.get(request.params.holdId);
      if (!hold || hold.userId !== authentication.value.user.id) {
        return sendApiError(
          reply,
          request.id,
          404,
          "HOLD_NOT_FOUND",
          "No encontramos este bloqueo de demostración.",
        );
      }
      if (hold.demoPayment) return reply.code(200).send(hold.demoPayment);
      if (
        hold.status !== "held" ||
        Date.now() >= new Date(hold.expiresAt).getTime()
      ) {
        return sendApiError(
          reply,
          request.id,
          409,
          "HOLD_EXPIRED",
          "El bloqueo ya venció o se canceló. Volvé a cotizar antes de intentar el pago.",
        );
      }

      const amountMinor =
        hold.quote.components.find((component) => component.kind === "charge")
          ?.amountMinor ?? 0;
      const bookingId = randomUUID();
      const now = new Date().toISOString();
      const demoPayment: DemoPaymentResponse = {
        paymentId: randomUUID(),
        bookingId,
        holdId: hold.holdId,
        paymentMethodId: request.body.paymentMethodId,
        status: "simulated_approved",
        simulated: true,
        availability: "unverified",
        paidAt: now,
        amountMinor,
        currency: "ARS",
        quote: hold.quote,
      };
      stays.set(bookingId, {
        bookingId,
        userId: authentication.value.user.id,
        spaceId: hold.quote.spaceId,
        quote: hold.quote,
        status: "confirmed",
        createdAt: now,
      });
      hold.demoPayment = demoPayment;
      hold.status = "simulated_paid";
      return reply.code(201).send(demoPayment);
    },
  );

  app.post<{ Params: { bookingId: string } }>(
    "/v1/demo-bookings/:bookingId/complete",
    async (request, reply): Promise<CompleteDemoStayResponse | unknown> => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }
      const stay = stays.get(request.params.bookingId);
      if (!stay || stay.userId !== authentication.value.user.id) {
        return sendApiError(
          reply,
          request.id,
          404,
          "DEMO_BOOKING_NOT_FOUND",
          "No encontramos esta estadía de demostración.",
        );
      }
      stay.status = "completed";
      stay.completedAt ??= new Date().toISOString();
      return reply.send({
        bookingId: stay.bookingId,
        status: "completed",
        completedAt: stay.completedAt,
        simulated: true,
      } satisfies CompleteDemoStayResponse);
    },
  );

  app.post<{
    Params: { bookingId: string };
    Body: CreateParkingReviewRequest;
  }>(
    "/v1/demo-bookings/:bookingId/review",
    {
      schema: {
        body: {
          type: "object",
          required: ["stars"],
          additionalProperties: false,
          properties: {
            stars: { type: "integer", minimum: 1, maximum: 5 },
            comment: { type: "string", maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }
      const stay = stays.get(request.params.bookingId);
      if (!stay || stay.userId !== authentication.value.user.id) {
        return sendApiError(
          reply,
          request.id,
          404,
          "DEMO_BOOKING_NOT_FOUND",
          "No encontramos esta estadía de demostración.",
        );
      }
      if (stay.status !== "completed") {
        return sendApiError(
          reply,
          request.id,
          409,
          "STAY_NOT_COMPLETED",
          "Podés valorar el estacionamiento después de completar la estadía.",
        );
      }
      const existing = reviewsBySpace.get(stay.spaceId) ?? [];
      if (existing.some(({ review }) => review.bookingId === stay.bookingId)) {
        return sendApiError(
          reply,
          request.id,
          409,
          "REVIEW_ALREADY_SUBMITTED",
          "Esta estadía ya tiene una opinión.",
        );
      }
      const review: ParkingReviewItem = {
        reviewId: randomUUID(),
        bookingId: stay.bookingId,
        stars: request.body.stars,
        comment: request.body.comment?.trim() ?? "",
        createdAt: new Date().toISOString(),
        verifiedStay: true,
      };
      reviewsBySpace.set(stay.spaceId, [
        ...existing,
        { userId: stay.userId, review },
      ]);
      return reply.code(201).send(review);
    },
  );

  app.get<{ Params: { spaceId: string } }>(
    "/v1/parking-spaces/:spaceId/ratings",
    async (request): Promise<ParkingRatingSummaryResponse> => {
      const reviews = (reviewsBySpace.get(request.params.spaceId) ?? [])
        .map(({ review }) => review)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const count = reviews.length;
      const average = count
        ? Math.round(
            (reviews.reduce((sum, review) => sum + review.stars, 0) / count) *
              10,
          ) / 10
        : null;
      return {
        spaceId: request.params.spaceId,
        average,
        count,
        reviews: reviews.slice(0, 20),
      };
    },
  );

  return app;
}
