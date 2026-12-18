import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type {
  AvailabilityResponse,
  CompleteDemoStayResponse,
  ConfirmDemoExtensionRequest,
  ConfirmDemoExtensionResponse,
  CreateHoldRequest,
  CreateParkingReviewRequest,
  DemoCurrentStayResponse,
  DemoExtensionQuoteRequest,
  DemoExtensionQuoteResponse,
  DemoPaymentRequest,
  DemoPaymentResponse,
  DemoStaySummary,
  HoldResponse,
  ParkingReviewItem,
  QuoteRequest,
  QuoteResponse,
} from "@izipark/contracts";
import {
  createDemoQuote,
  demoPricingConfig,
  getDemoParkingRule,
  isWithinDemoAccessWindow,
} from "../booking/demoPricing.js";
import { sendApiError } from "../http/apiError.js";
import type {
  DemoHold,
  DemoStay,
  StoredExtensionQuote,
  StoredParkingReview,
  StoredQuote,
  authenticateSupabase,
  completeStoredDemoBooking,
  getOwnedSavedVehiclePlate,
  loadCurrentDemoBooking,
  loadDemoBookingRow,
  registerDemoBooking,
  saveVisitMovement,
  updateDemoBookingExtension,
} from "../app.js";

interface BookingRouteDependencies {
  quotes: Map<string, StoredQuote>;
  holds: Map<string, DemoHold>;
  holdsByIdempotencyKey: Map<string, string>;
  stays: Map<string, DemoStay>;
  extensionQuotes: Map<string, StoredExtensionQuote>;
  reviewsBySpace: Map<string, StoredParkingReview[]>;
  demoHoldDurationMs: number;
  holdResponse: (hold: DemoHold) => HoldResponse;
  authenticateSupabase: typeof authenticateSupabase;
  completeStoredDemoBooking: typeof completeStoredDemoBooking;
  getOwnedSavedVehiclePlate: typeof getOwnedSavedVehiclePlate;
  loadCurrentDemoBooking: typeof loadCurrentDemoBooking;
  loadDemoBookingRow: typeof loadDemoBookingRow;
  registerDemoBooking: typeof registerDemoBooking;
  saveVisitMovement: typeof saveVisitMovement;
  updateDemoBookingExtension: typeof updateDemoBookingExtension;
}

export function registerBookingRoutes(
  app: FastifyInstance,
  dependencies: BookingRouteDependencies,
) {
  const {
    quotes,
    holds,
    holdsByIdempotencyKey,
    stays,
    extensionQuotes,
    reviewsBySpace,
    demoHoldDurationMs,
    holdResponse,
    authenticateSupabase,
    completeStoredDemoBooking,
    getOwnedSavedVehiclePlate,
    loadCurrentDemoBooking,
    loadDemoBookingRow,
    registerDemoBooking,
    saveVisitMovement,
    updateDemoBookingExtension,
  } = dependencies;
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
        expiresAt: new Date(now + demoHoldDurationMs).toISOString(),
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
      const stay: DemoStay = {
        bookingId,
        userId: authentication.value.user.id,
        spaceId: hold.quote.spaceId,
        quote: hold.quote,
        status: "confirmed",
        createdAt: now,
      };
      if (!(await registerDemoBooking(authentication.value, stay))) {
        return sendApiError(
          reply,
          request.id,
          503,
          "DEMO_BOOKING_STORAGE_UNAVAILABLE",
          "El pago de prueba no se registró porque no pudimos guardar la estadía. Revisá la migración de estadías y volvé a intentarlo.",
          true,
        );
      }
      stays.set(bookingId, stay);
      hold.demoPayment = demoPayment;
      hold.status = "simulated_paid";
      return reply.code(201).send(demoPayment);
    },
  );

  app.get(
    "/v1/demo-bookings/current",
    async (request, reply): Promise<DemoCurrentStayResponse | unknown> => {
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
      const row = await loadCurrentDemoBooking(authentication.value);
      if (row === undefined) {
        return sendApiError(
          reply,
          request.id,
          503,
          "DEMO_BOOKING_STORAGE_UNAVAILABLE",
          "No pudimos consultar tu estadía. Revisá la migración de estadías e intentá de nuevo.",
          true,
        );
      }
      if (!row) return { stay: null };
      const parking = getDemoParkingRule(row.space_id);
      if (!parking) return { stay: null };
      const stay: DemoStaySummary = {
        bookingId: row.booking_id,
        spaceId: row.space_id,
        title: parking.title,
        address: parking.address,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        activity: "active",
        simulated: true,
        availability: "unverified",
      };
      return { stay };
    },
  );

  app.post<{
    Params: { bookingId: string };
    Body: DemoExtensionQuoteRequest;
  }>(
    "/v1/demo-bookings/:bookingId/extension-quote",
    {
      schema: {
        body: {
          type: "object",
          required: ["endsAt"],
          additionalProperties: false,
          properties: { endsAt: { type: "string", format: "date-time" } },
        },
      },
    },
    async (request, reply): Promise<DemoExtensionQuoteResponse | unknown> => {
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
      const row = await loadDemoBookingRow(
        authentication.value,
        request.params.bookingId,
      );
      if (row === undefined) {
        return sendApiError(
          reply,
          request.id,
          503,
          "DEMO_BOOKING_STORAGE_UNAVAILABLE",
          "No pudimos consultar la estadía para cotizar la extensión.",
          true,
        );
      }
      if (!row || row.status !== "confirmed") {
        return sendApiError(
          reply,
          request.id,
          404,
          "DEMO_BOOKING_NOT_FOUND",
          "No encontramos una estadía activa para extender.",
        );
      }
      const now = Date.now();
      const startsAt = new Date(row.starts_at).getTime();
      const currentEndsAt = new Date(row.ends_at).getTime();
      if (startsAt > now || currentEndsAt <= now) {
        return sendApiError(
          reply,
          request.id,
          409,
          "DEMO_STAY_NOT_ACTIVE",
          "La extensión está disponible mientras la estadía esté activa.",
        );
      }
      if (
        new Date(request.body.endsAt).getTime() - startsAt >
        7 * 24 * 60 * 60 * 1000
      ) {
        return sendApiError(
          reply,
          request.id,
          422,
          "INVALID_INTERVAL",
          "La estadía completa no puede superar los 7 días desde la entrada original.",
        );
      }
      const extension = createDemoQuote(
        {
          spaceId: row.space_id,
          startsAt: row.ends_at,
          endsAt: request.body.endsAt,
          vehicle: row.quote.vehicle,
        },
        { extension: true },
      );
      if (!extension.ok) {
        return sendApiError(
          reply,
          request.id,
          extension.error.statusCode,
          extension.error.code,
          extension.error.message,
        );
      }
      extensionQuotes.set(extension.quote.quoteId, {
        userId: authentication.value.user.id,
        bookingId: row.booking_id,
        quote: extension.quote,
        previousEndsAt: row.ends_at,
      });
      return {
        bookingId: row.booking_id,
        quote: extension.quote,
        currentEndsAt: row.ends_at,
      };
    },
  );

  app.post<{
    Params: { bookingId: string };
    Body: ConfirmDemoExtensionRequest;
  }>(
    "/v1/demo-bookings/:bookingId/extend",
    {
      schema: {
        body: {
          type: "object",
          required: ["quoteId", "acceptedQuoteVersion", "paymentMethodId"],
          additionalProperties: false,
          properties: {
            quoteId: { type: "string", minLength: 1 },
            acceptedQuoteVersion: { type: "string", minLength: 1 },
            paymentMethodId: { type: "string", minLength: 1 },
          },
        },
      },
    },
    async (request, reply): Promise<ConfirmDemoExtensionResponse | unknown> => {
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
      const storedQuote = extensionQuotes.get(request.body.quoteId);
      if (
        !storedQuote ||
        storedQuote.userId !== authentication.value.user.id ||
        storedQuote.bookingId !== request.params.bookingId ||
        storedQuote.quote.ruleVersion !== request.body.acceptedQuoteVersion
      ) {
        return sendApiError(
          reply,
          request.id,
          409,
          "EXTENSION_QUOTE_CHANGED",
          "La cotización de extensión venció o cambió. Volvé a consultar el precio.",
        );
      }
      if (storedQuote.result) return reply.send(storedQuote.result);

      const updated = await updateDemoBookingExtension(
        authentication.value,
        request.params.bookingId,
        storedQuote.previousEndsAt,
        storedQuote.quote,
      );
      if (!updated) {
        return sendApiError(
          reply,
          request.id,
          409,
          "DEMO_STAY_NOT_ACTIVE",
          "No se pudo extender: la estadía venció o cambió. Consultá una nueva extensión.",
        );
      }
      const amountMinor =
        storedQuote.quote.components.find(
          (component) => component.kind === "charge",
        )?.amountMinor ?? 0;
      const result: ConfirmDemoExtensionResponse = {
        bookingId: request.params.bookingId,
        spaceId: storedQuote.quote.spaceId,
        previousEndsAt: storedQuote.previousEndsAt,
        endsAt: storedQuote.quote.endsAt,
        paymentMethodId: request.body.paymentMethodId,
        extensionAmountMinor: amountMinor,
        status: "simulated_approved",
        simulated: true,
        availability: "unverified",
      };
      storedQuote.result = result;
      extensionQuotes.set(request.body.quoteId, storedQuote);
      const inMemoryStay = stays.get(request.params.bookingId);
      if (inMemoryStay) inMemoryStay.quote.endsAt = storedQuote.quote.endsAt;
      return reply.code(200).send(result);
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
      const storedStay = await loadDemoBookingRow(
        authentication.value,
        request.params.bookingId,
      );
      if (storedStay === undefined) {
        return sendApiError(
          reply,
          request.id,
          503,
          "DEMO_BOOKING_STORAGE_UNAVAILABLE",
          "No pudimos consultar la estadía para finalizarla.",
          true,
        );
      }
      if (!storedStay) {
        return sendApiError(
          reply,
          request.id,
          404,
          "DEMO_BOOKING_NOT_FOUND",
          "No encontramos esta estadía de demostración.",
        );
      }
      if (
        storedStay.status !== "completed" &&
        !(await completeStoredDemoBooking(
          authentication.value,
          storedStay.booking_id,
        ))
      ) {
        return sendApiError(
          reply,
          request.id,
          503,
          "DEMO_BOOKING_STORAGE_UNAVAILABLE",
          "No pudimos guardar el cierre de la estadía.",
          true,
        );
      }
      const stay = stays.get(request.params.bookingId);
      const completedAt = storedStay.completed_at ?? new Date().toISOString();
      if (stay) {
        stay.status = "completed";
        stay.completedAt = completedAt;
      }
      return reply.send({
        bookingId: storedStay.booking_id,
        status: "completed",
        completedAt,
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
      const storedStay = await loadDemoBookingRow(
        authentication.value,
        request.params.bookingId,
      );
      if (storedStay === undefined) {
        return sendApiError(
          reply,
          request.id,
          503,
          "DEMO_BOOKING_STORAGE_UNAVAILABLE",
          "No pudimos consultar la estadía para guardar la valoración.",
          true,
        );
      }
      if (!storedStay) {
        return sendApiError(
          reply,
          request.id,
          404,
          "DEMO_BOOKING_NOT_FOUND",
          "No encontramos esta estadía de demostración.",
        );
      }
      const stay = stays.get(request.params.bookingId) ?? {
        bookingId: storedStay.booking_id,
        userId: storedStay.user_id,
        spaceId: storedStay.space_id,
        quote: storedStay.quote,
        status: storedStay.status,
        createdAt: storedStay.created_at,
        ...(storedStay.completed_at
          ? { completedAt: storedStay.completed_at }
          : {}),
      };
      stays.set(stay.bookingId, stay);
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
      const existingReview = existing.find(
        ({ review }) => review.bookingId === stay.bookingId,
      )?.review;
      if (existingReview) {
        const parking = getDemoParkingRule(stay.spaceId);
        const saved = await saveVisitMovement(authentication.value, {
          bookingId: stay.bookingId,
          title: parking?.title ?? "Estacionamiento visitado",
          spaceId: stay.spaceId,
          stars: existingReview.stars,
          reviewId: existingReview.reviewId,
        });
        if (!saved) {
          return sendApiError(
            reply,
            request.id,
            503,
            "MOVEMENT_STORAGE_UNAVAILABLE",
            "Guardamos tu calificación, pero no pudimos guardar el movimiento. Revisá la migración de movimientos e intentá de nuevo.",
            true,
          );
        }
        return reply.send(existingReview);
      }
      const review: ParkingReviewItem = {
        reviewId: randomUUID(),
        bookingId: stay.bookingId,
        stars: request.body.stars,
        comment: request.body.comment?.trim() ?? "",
        createdAt: new Date().toISOString(),
        verifiedStay: true,
      };
      const parking = getDemoParkingRule(stay.spaceId);
      const saved = await saveVisitMovement(authentication.value, {
        bookingId: stay.bookingId,
        title: parking?.title ?? "Estacionamiento visitado",
        spaceId: stay.spaceId,
        stars: review.stars,
        reviewId: review.reviewId,
      });
      if (!saved) {
        return sendApiError(
          reply,
          request.id,
          503,
          "MOVEMENT_STORAGE_UNAVAILABLE",
          "No pudimos guardar el movimiento. Revisá que esté aplicada la migración de Movimientos e intentá otra vez.",
          true,
        );
      }
      reviewsBySpace.set(stay.spaceId, [
        ...existing,
        { userId: stay.userId, review },
      ]);
      return reply.code(201).send(review);
    },
  );
}
