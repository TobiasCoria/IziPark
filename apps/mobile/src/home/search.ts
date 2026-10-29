import type { ParkingSupplyKind } from "@izipark/contracts";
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
    const { type, id } = option.osmElement;

    return {
      badgeLabel: "OpenStreetMap",
      cardGuidance:
        "Registro OSM · ubicación, operación y disponibilidad sin verificar",
      detailTitle: "Registro sin validar",
      detailMessage:
        "El lugar figura en OpenStreetMap. Su ubicación y sus datos pueden estar desactualizados; no confirmamos que opere, tenga disponibilidad ni precios vigentes.",
      sourceDetail: `OpenStreetMap · ${type} ${id}`,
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

  return undefined;
}
