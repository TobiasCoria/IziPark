import { describe, expect, it } from "vitest";

import type { Destination, ParkingOption } from "../../src/home/fixtures";
import {
  getSupplyPresentation,
  normalizeDestinationQuery,
  searchParking,
} from "../../src/home/search";
import { destinations, parkingOptions } from "../../src/home/fixtures";

describe("normalizeDestinationQuery", () => {
  it("trims whitespace and ignores case and diacritics", () => {
    expect(normalizeDestinationQuery("  PLAZA ITALIA  ")).toBe("plaza italia");
    expect(normalizeDestinationQuery("  Güemes  ")).toBe("guemes");
  });
});

describe("searchParking", () => {
  it("returns deterministic results for a known destination", () => {
    const resultIds = searchParking(
      "  plaza ítalia ",
      destinations,
      parkingOptions,
    ).map((result) => result.id);

    expect(resultIds).toEqual([
      "private-palermo-courtyard",
      "traditional-borges-garage",
      "street-thames-guidance",
    ]);
  });

  it("returns an honest empty result for unknown text", () => {
    expect(
      searchParking("Unknown destination", destinations, parkingOptions),
    ).toEqual([]);
  });

  it("orders matches by match quality, then distance, then id", () => {
    const testDestinations: readonly Destination[] = [
      {
        id: "exact",
        name: "Central",
        area: "Test area",
        searchTerms: ["Downtown"],
      },
      {
        id: "alias",
        name: "Central Station",
        area: "Test area",
        searchTerms: ["Central"],
      },
    ];
    const testOptions: readonly ParkingOption[] = [
      makeOption("far-exact", "exact", 400),
      makeOption("z-near-exact", "exact", 100),
      makeOption("a-near-exact", "exact", 100),
      makeOption("alias-match", "alias", 50),
    ];

    expect(testOptions[0]).toMatchObject({
      kind: "private_space",
      title: "far-exact",
      destinationDistanceMeters: 400,
    });

    expect(
      searchParking("central", testDestinations, testOptions).map(
        (result) => result.id,
      ),
    ).toEqual(["a-near-exact", "z-near-exact", "far-exact", "alias-match"]);
  });
});

describe("getSupplyPresentation", () => {
  it("describes private demo supply without claiming live availability", () => {
    expect(getSupplyPresentation("private_space")).toEqual({
      label: "Reservable private demo",
      guidance: "Demo reservation eligibility · No live availability",
    });
  });

  it("keeps traditional and street supply informational and non-reservable", () => {
    expect(getSupplyPresentation("traditional_parking")).toEqual({
      label: "Traditional parking guidance",
      guidance: "Information only · Payment handled externally",
    });
    expect(getSupplyPresentation("street_recommendation")).toEqual({
      label: "Street parking guidance",
      guidance: "Check local signs and public rules · Not reservable",
    });
  });
});

function makeOption(
  id: string,
  destinationId: string,
  distanceMeters: number,
): ParkingOption {
  return {
    id,
    destinationId,
    title: id,
    address: "Fictitious address",
    destinationDistanceMeters: distanceMeters,
    kind: "private_space",
    note: "Fictitious test option",
  };
}
