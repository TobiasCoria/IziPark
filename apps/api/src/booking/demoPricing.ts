import { randomUUID } from "node:crypto";
import type {
  BookingApiErrorCode,
  QuoteRequest,
  QuoteResponse,
} from "@izipark/contracts";

const ROSARIO_TIME_ZONE = "America/Argentina/Buenos_Aires";
const MINIMUM_DURATION_MS = 30 * 60 * 1000;
const WEEK_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const HOURLY_RATE_MINOR = 700_000;
const WEEKLY_RATE_MINOR = 20_000_000;
const RULE_VERSION = "demo-parking-rates-v1";
const DISPLAY_NOTICE = "Simulación — no se realizará un cobro" as const;

interface DemoParkingRule {
  kind: "private_space" | "traditional_parking";
  title: string;
  address: string;
  bookable: boolean;
}

/**
 * Values supplied by Product for a demo only. Catamarca remains informational
 * because its OSM record is not verified as reservable supply.
 */
const demoParkingRules: Record<string, DemoParkingRule> = {
  "osm-cartamarca": {
    kind: "traditional_parking",
    title: "Estacionamiento Cartamarca",
    address: "Catamarca · Rosario",
    bookable: false,
  },
  "demo-riomio-01": {
    kind: "private_space",
    title: "Cochera ficticia cerca de Río Mío",
    address: "Ubicación inventada en la zona · Rosario",
    bookable: true,
  },
};

export interface DemoQuoteFailure {
  code: BookingApiErrorCode;
  statusCode: 400 | 404 | 409 | 422;
  message: string;
}

export type DemoQuoteResult =
  { ok: true; quote: QuoteResponse } | { ok: false; error: DemoQuoteFailure };

function invalidInterval(message: string): DemoQuoteResult {
  return {
    ok: false,
    error: { code: "INVALID_INTERVAL", statusCode: 400, message },
  };
}

function localMinutes(instant: Date): number | undefined {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ROSARIO_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);

  if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
    return undefined;
  }

  return hour * 60 + minute;
}

export function isWithinDemoAccessWindow(
  startsAt: string,
  endsAt: string,
): boolean {
  const start = new Date(startsAt);
  const end = new Date(endsAt);

  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    return false;
  }

  const startMinutes = localMinutes(start);
  const endMinutes = localMinutes(end);
  const opensAt = 6 * 60;
  const closesAt = 22 * 60;

  return (
    startMinutes !== undefined &&
    endMinutes !== undefined &&
    startMinutes >= opensAt &&
    startMinutes < closesAt &&
    endMinutes >= opensAt &&
    endMinutes <= closesAt
  );
}

function isExitWithinDemoAccessWindow(endsAt: string): boolean {
  const end = new Date(endsAt);
  if (!Number.isFinite(end.getTime())) return false;
  const endMinutes = localMinutes(end);
  return endMinutes !== undefined && endMinutes >= 6 * 60 && endMinutes <= 22 * 60;
}

function validateVehicle(
  vehicle: QuoteRequest["vehicle"],
): BookingApiErrorCode | undefined {
  if (vehicle.kind === "saved") {
    return vehicle.vehicleId.trim() ? undefined : "INVALID_VEHICLE";
  }

  const normalizedModel = vehicle.model.trim();
  const normalizedPlate = vehicle.plate.toUpperCase().replace(/[\s-]/g, "");

  if (!normalizedModel || normalizedModel.length > 80) {
    return "INVALID_THIRD_PARTY_VEHICLE";
  }

  if (!/^[A-Z0-9]{5,12}$/.test(normalizedPlate)) {
    return "INVALID_THIRD_PARTY_VEHICLE";
  }

  return undefined;
}

function normalizeVehicle(
  vehicle: QuoteRequest["vehicle"],
): QuoteRequest["vehicle"] {
  if (vehicle.kind === "saved") {
    return { kind: "saved", vehicleId: vehicle.vehicleId.trim() };
  }

  return {
    kind: "third_party",
    model: vehicle.model.trim(),
    plate: vehicle.plate.toUpperCase().replace(/[\s-]/g, ""),
  };
}

/**
 * Creates an illustrative quote only. Callers must separately authorize the
 * user, verify saved-vehicle ownership, and verify live/demo availability.
 */
export function createDemoQuote(
  request: QuoteRequest,
  options: { extension?: boolean } = {},
): DemoQuoteResult {
  const parking = demoParkingRules[request.spaceId];

  if (!parking) {
    return {
      ok: false,
      error: {
        code: "SPACE_NOT_FOUND",
        statusCode: 404,
        message: "No encontramos esta opción de estacionamiento.",
      },
    };
  }

  if (!parking.bookable || parking.kind !== "private_space") {
    return {
      ok: false,
      error: {
        code: "SPACE_NOT_BOOKABLE",
        statusCode: 409,
        message:
          "Este estacionamiento es informativo y no admite reservas desde Izipark.",
      },
    };
  }

  const vehicleError = validateVehicle(request.vehicle);

  if (vehicleError) {
    return {
      ok: false,
      error: {
        code: vehicleError,
        statusCode: 422,
        message:
          request.vehicle.kind === "saved"
            ? "Elegí un vehículo válido de tu cuenta."
            : "Revisá el modelo y la patente del auto de tercero.",
      },
    };
  }

  if (
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(request.startsAt) ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(request.endsAt)
  ) {
    return invalidInterval("La fecha y hora deben incluir su zona horaria.");
  }

  const start = new Date(request.startsAt);
  const end = new Date(request.endsAt);
  const durationMs = end.getTime() - start.getTime();

  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    return invalidInterval("La fecha o la hora no tienen un formato válido.");
  }

  if (start.getTime() <= Date.now()) {
    return invalidInterval("La fecha de entrada debe ser futura.");
  }

  if (durationMs < MINIMUM_DURATION_MS || durationMs > WEEK_DURATION_MS) {
    return invalidInterval("La estadía debe durar entre 30 minutos y 7 días.");
  }

  if (
    options.extension
      ? !isExitWithinDemoAccessWindow(request.endsAt)
      : !isWithinDemoAccessWindow(request.startsAt, request.endsAt)
  ) {
    return invalidInterval(
      options.extension
        ? "La nueva hora de salida debe ser entre las 06:00 y las 22:00, hora de Rosario."
        : "La entrada y la salida deben ser entre las 06:00 y las 22:00, hora de Rosario.",
    );
  }

  const isExactWeek = durationMs === WEEK_DURATION_MS;
  const amountMinor = isExactWeek
    ? WEEKLY_RATE_MINOR
    : Math.ceil(durationMs / (60 * 60 * 1000)) * HOURLY_RATE_MINOR;
  const vehicle = normalizeVehicle(request.vehicle);
  const rateLabel = isExactWeek
    ? "Tarifa simulada por 7 días exactos"
    : `Tarifa simulada por hora iniciada: ${Math.ceil(durationMs / (60 * 60 * 1000))} h`;

  return {
    ok: true,
    quote: {
      quoteId: randomUUID(),
      spaceId: request.spaceId,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      vehicle,
      simulated: true,
      ruleVersion: RULE_VERSION,
      components: [
        {
          kind: "charge",
          code: isExactWeek ? "weekly_rate" : "started_hour_rate",
          label: rateLabel,
          amountMinor,
          currency: "ARS",
        },
        {
          kind: "information",
          code: "hours_coverage_unconfigured",
          label:
            "La cobertura en Horas no está configurada para esta demostración.",
        },
      ],
      displayNotice: DISPLAY_NOTICE,
    },
  };
}

export const demoPricingConfig = {
  timeZone: ROSARIO_TIME_ZONE,
  accessWindow: { days: "monday-sunday", opensAt: "06:00", closesAt: "22:00" },
  minimumDurationMinutes: 30,
  maximumDurationDays: 7,
  hourlyRateArs: 7_000,
  exactSevenDayRateArs: 200_000,
  ruleVersion: RULE_VERSION,
} as const;

export function getDemoParkingRule(
  spaceId: string,
): DemoParkingRule | undefined {
  return demoParkingRules[spaceId];
}
