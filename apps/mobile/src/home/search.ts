import {
  isAvailabilityReportFresh,
  type ParkingSupplyKind,
} from "@izipark/contracts";
import type { Destination, ParkingOption } from "./fixtures";

export interface SupplyPresentation {
  label: string;
  guidance: string;
}

export interface DataSourcePresentation {
  badgeLabel: string;
  cardGuidance: string;
  detailTitle: string;
  detailMessage: string;
  sourceDetail: string;
}

export function getAvailabilityReportNote(report: {
  availableSpaces?: number;
  reportedAt: string;
  capacity: number;
  fresh: boolean;
}): string {
  const date = new Date(report.reportedAt);
  const time = Number.isNaN(date.getTime())
    ? "hora desconocida"
    : date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  if (
    !report.fresh ||
    !isAvailabilityReportFresh("host_reported", report.reportedAt)
  ) {
    return `Último reporte del anfitrión vencido · ${time}. Disponibilidad sin confirmar.`;
  }
  return `Anfitrión informó ${report.availableSpaces ?? "un dato sin cantidad"} de ${report.capacity} lugares libres a las ${time}; no es una confirmación del operador.`;
}

interface DestinationMatch {
  destinationId: string;
  score: number;
}

const supplyPresentation = {
  private_space: {
    label: "Cochera privada · demo",
    guidance: "Ejemplo ficticio · Sin disponibilidad confirmada",
  },
  traditional_parking: {
    label: "Estacionamiento tradicional",
    guidance: "Solo informativo · Condiciones a confirmar con el operador",
  },
  street_recommendation: {
    label: "Referencia de estacionamiento en calle",
    guidance: "No reservable · Revisá la señalización y las normas locales",
  },
} satisfies Record<ParkingSupplyKind, SupplyPresentation>;

export function normalizeDestinationQuery(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function suggestDestinations(
  query: string,
  availableDestinations: readonly Destination[],
): Destination[] {
  const normalizedQuery = normalizeDestinationQuery(query);

  if (!normalizedQuery) {
    return [...availableDestinations];
  }

  return availableDestinations
    .map((destination) => ({
      destination,
      match: matchDestination(destination, normalizedQuery),
    }))
    .filter(
      (entry): entry is { destination: Destination; match: DestinationMatch } =>
        entry.match !== undefined,
    )
    .sort(
      (left, right) =>
        left.match.score - right.match.score ||
        left.destination.name.localeCompare(right.destination.name, "es"),
    )
    .map(({ destination }) => destination);
}

export function searchParking(
  query: string,
  availableDestinations: readonly Destination[],
  availableOptions: readonly ParkingOption[],
): ParkingOption[] {
  const normalizedQuery = normalizeDestinationQuery(query);

  if (!normalizedQuery) {
    return [];
  }

  const matches = availableDestinations
    .map((destination) => matchDestination(destination, normalizedQuery))
    .filter((match): match is DestinationMatch => match !== undefined);
  const scoreByDestination = new Map(
    matches.map((match) => [match.destinationId, match.score]),
  );

  return availableOptions
    .filter((option) => scoreByDestination.has(option.destinationId))
    .sort((left, right) => {
      const scoreDifference =
        (scoreByDestination.get(left.destinationId) ??
          Number.MAX_SAFE_INTEGER) -
        (scoreByDestination.get(right.destinationId) ??
          Number.MAX_SAFE_INTEGER);

      return (
        scoreDifference ||
        left.destinationDistanceMeters - right.destinationDistanceMeters ||
        left.id.localeCompare(right.id, "en-US")
      );
    });
}

export function getSupplyPresentation(
  kind: ParkingSupplyKind,
): SupplyPresentation {
  return supplyPresentation[kind];
}

export function getDataSourcePresentation(
  option: Pick<
    ParkingOption,
    "osmElement" | "dataSource" | "listingMode" | "locationApproximate"
  >,
): DataSourcePresentation {
  if (option.osmElement) {
    return {
      badgeLabel: "Referencia",
      cardGuidance:
        "Referencia de mapa · operación y disponibilidad sin confirmar",
      detailTitle: "Referencia informativa",
      detailMessage:
        "Figura como estacionamiento en un mapa comunitario. La ubicación puede estar desactualizada; Izipark no confirma operación, acceso, disponibilidad ni precios.",
      sourceDetail: "Mapa comunitario · información no verificada",
    };
  }

  if (option.dataSource === "host") {
    const reservable = option.listingMode === "reservable";
    return {
      badgeLabel: "Anfitrión · demo",
      cardGuidance: reservable
        ? "Publicación aprobada en demo · disponibilidad y ubicación sin verificar"
        : "Publicación de anfitrión · solo informativa",
      detailTitle: "Publicación de anfitrión · demostración",
      detailMessage: reservable
        ? "La publicación pasó una aprobación simulada. No confirma identidad, disponibilidad ni ubicación exacta, y todavía no permite completar una reserva real."
        : "Esta ficha está publicada solo como información. No se puede reservar desde Izipark.",
      sourceDetail: "Anfitrión Izipark · publicación de demostración",
    };
  }

  if (option.dataSource === "catalog") {
    return {
      badgeLabel: "Catálogo Izipark",
      cardGuidance: "Referencia informativa · datos y operación a confirmar",
      detailTitle: "Ficha informativa del catálogo",
      detailMessage:
        "Esta referencia se incorporó manualmente al catálogo para orientar la búsqueda. Izipark no confirma que opere, tenga disponibilidad ni precios vigentes.",
      sourceDetail: "Catálogo Izipark · carga demostrativa",
    };
  }

  if (option.dataSource === "verified_catalog") {
    return {
      badgeLabel: "Publicación Izipark",
      cardGuidance:
        option.listingMode === "reservable"
          ? "Aprobada · ubicación en Google Maps · tarifa declarada · disponibilidad sin verificar"
          : "Aprobada · informativa · ubicación en Google Maps · operación sin verificar",
      detailTitle: "Publicación aprobada de anfitrión",
      detailMessage:
        option.listingMode === "reservable"
          ? "La publicación fue aprobada y su ubicación se fijó con Google Maps. La tarifa es declarada por el anfitrión; la disponibilidad no está conectada en tiempo real y debe confirmarse antes de reservar."
          : "La publicación fue aprobada y su ubicación se fijó con Google Maps. Es informativa y no permite reservar desde Izipark.",
      sourceDetail: "Izipark · publicación de anfitrión aprobada",
    };
  }

  if (option.dataSource === "google_places") {
    return {
      badgeLabel: "Google Maps",
      cardGuidance:
        "Lugar listado en Google Maps · acceso y disponibilidad sin confirmar",
      detailTitle: "Referencia de Google Maps",
      detailMessage:
        "Google Maps identifica este lugar como estacionamiento. Izipark no confirma que acepte público, que esté operativo ni que tenga plazas disponibles o precios vigentes.",
      sourceDetail: "Google Places · referencia informativa",
    };
  }

  return {
    badgeLabel: "Dato ficticio",
    cardGuidance: "Ejemplo de demostración · no representa una cochera real",
    detailTitle: "Dato ficticio de demostración",
    detailMessage:
      "La ubicación y los datos de esta opción son inventados para la demostración. No representa un estacionamiento real ni se puede reservar.",
    sourceDetail: "Demostración · ubicación inventada",
  };
}

function matchDestination(
  destination: Destination,
  normalizedQuery: string,
): DestinationMatch | undefined {
  const name = normalizeDestinationQuery(destination.name);
  const terms = destination.searchTerms.map(normalizeDestinationQuery);
  const candidateScores = [
    getTextMatchScore(name, normalizedQuery, 0),
    ...terms.map((term) => getTextMatchScore(term, normalizedQuery, 1)),
  ].filter((score): score is number => score !== undefined);

  if (candidateScores.length === 0) {
    return undefined;
  }

  return {
    destinationId: destination.id,
    score: Math.min(...candidateScores),
  };
}

function getTextMatchScore(
  candidate: string,
  query: string,
  sourcePenalty: number,
): number | undefined {
  if (candidate === query) {
    return sourcePenalty;
  }

  if (candidate.startsWith(query)) {
    return 2 + sourcePenalty;
  }

  if (candidate.includes(query)) {
    return 4 + sourcePenalty;
  }

  const queryTerms = query.split(" ").filter(Boolean);
  const candidateTerms = new Set(candidate.split(" ").filter(Boolean));

  if (queryTerms.every((term) => candidateTerms.has(term))) {
    return 6 + sourcePenalty;
  }

  const meaningfulQueryTerms = queryTerms.filter((term) => term.length >= 3);
  if (
    meaningfulQueryTerms.length > 0 &&
    meaningfulQueryTerms.every((queryTerm) =>
      [...candidateTerms].some((candidateTerm) =>
        isTypoTolerantTokenMatch(queryTerm, candidateTerm),
      ),
    )
  ) {
    return 12 + sourcePenalty;
  }

  return undefined;
}

function isTypoTolerantTokenMatch(query: string, candidate: string): boolean {
  if (query === candidate || candidate.startsWith(query)) return true;
  if (Math.abs(query.length - candidate.length) > 2) return false;
  const maxErrors = query.length >= 8 ? 2 : 1;
  return editDistanceAtMost(query, candidate, maxErrors);
}

function editDistanceAtMost(
  left: string,
  right: string,
  limit: number,
): boolean {
  if (Math.abs(left.length - right.length) > limit) return false;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    let rowMinimum = row;
    for (let column = 1; column <= right.length; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      const value = Math.min(
        previous[column]! + 1,
        current[column - 1]! + 1,
        previous[column - 1]! + substitutionCost,
      );
      current[column] = value;
      rowMinimum = Math.min(rowMinimum, value);
    }
    if (rowMinimum > limit) return false;
    previous = current;
  }
  return previous[right.length]! <= limit;
}
