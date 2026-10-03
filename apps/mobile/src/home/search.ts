import type { ParkingSupplyKind } from "@easypark/contracts";

import type { Destination, ParkingOption } from "./fixtures";

export interface SupplyPresentation {
  label: string;
  guidance: string;
}

interface DestinationMatch {
  destinationId: string;
  score: number;
}

const supplyPresentation = {
  private_space: {
    label: "Reservable private demo",
    guidance: "Demo reservation eligibility · No live availability",
  },
  traditional_parking: {
    label: "Traditional parking guidance",
    guidance: "Information only · Payment handled externally",
  },
  street_recommendation: {
    label: "Street parking guidance",
    guidance: "Check local signs and public rules · Not reservable",
  },
} satisfies Record<ParkingSupplyKind, SupplyPresentation>;

export function normalizeDestinationQuery(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en-US");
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

  return undefined;
}
