import type { CopilotParkingCatalogResponse } from "@izipark/contracts";
import type { ParkingOption } from "../home/fixtures";
import { destinations } from "../home/fixtures";
import type { DemoHostSpot } from "./demoHostSpots";

const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(/\/$/, "");

export function toParkingOption(spot: DemoHostSpot): ParkingOption | null {
  if (spot.status !== "approved") return null;
  const reference = destinations.find(
    (item) => item.id === spot.referenceDestinationId,
  );
  if (!reference) return null;
  const listingMode = spot.listingMode ?? "informational";
  return {
    id: spot.id,
    destinationId: reference.id,
    title: spot.garageName,
    address: `${spot.address} · ${spot.locality}`,
    destinationDistanceMeters: spot.destinationDistanceMeters,
    kind:
      listingMode === "reservable" && spot.garageType === "private"
        ? "private_space"
        : "traditional_parking",
    note:
      spot.source === "catalog"
        ? "Ficha incorporada al catálogo Izipark para consulta. Ubicación y operación sujetas a verificación."
        : `Publicación de anfitrión aprobada en modo demostración. ${listingMode === "informational" ? "Solo informativa." : "Disponibilidad sin verificar; no implica reserva confirmada."}`,
    // We deliberately avoid placing an unverified owner-entered address as an exact map pin.
    latitude: reference.latitude,
    longitude: reference.longitude,
    locationApproximate: true,
    dataSource: spot.source,
    listingMode,
    hostDetails: {
      capacity: spot.capacity,
      schedule: spot.schedule,
      hourlyRate: spot.hourlyRate,
      weeklyRate: spot.weeklyRate,
      covered: spot.covered,
      maxVehicleLengthCm: spot.maxVehicleLengthCm ?? null,
      maxVehicleWidthCm: spot.maxVehicleWidthCm ?? null,
      maxVehicleHeightCm: spot.maxVehicleHeightCm ?? null,
      accessRules: spot.accessRules,
      restrictions: spot.restrictions,
      description: spot.description,
    },
  };
}

export function isPublishedSpot(spot: DemoHostSpot) {
  return spot.status === "approved";
}

export async function loadApprovedHostCatalog(): Promise<ParkingOption[]> {
  if (!apiUrl) return [];
  try {
    const response = await fetch(`${apiUrl}/v1/copilot/parking-catalog`);
    if (!response.ok) return [];
    const body = (await response.json()) as CopilotParkingCatalogResponse;
    return body.results.flatMap((item) => {
      const reference = destinations.find(
        (destination) => destination.id === item.referenceDestinationId,
      );
      if (!reference) return [];
      const listingMode = item.listingMode;
      return [
        {
          id: item.id,
          destinationId: reference.id,
          title: item.name,
          address: `${item.address} · ${item.locality}`,
          destinationDistanceMeters: item.destinationDistanceMeters,
          kind:
            listingMode === "reservable" && item.garageType === "private"
              ? "private_space"
              : "traditional_parking",
          note:
            listingMode === "informational"
              ? "Publicación aprobada para consulta. No se puede reservar y la operación no está verificada."
              : "Publicación aprobada manualmente. Tarifa declarada por el anfitrión; disponibilidad sin verificar.",
          latitude: reference.latitude,
          longitude: reference.longitude,
          dataSource: "host" as const,
          listingMode,
          locationApproximate: true,
          hostDetails: {
            capacity: String(item.capacity),
            schedule: item.schedule,
            hourlyRate: item.hourlyRateArs === null ? "" : String(item.hourlyRateArs),
            weeklyRate: item.weeklyRateArs === null ? "" : String(item.weeklyRateArs),
            covered: item.covered,
            maxVehicleLengthCm: item.maxVehicleLengthCm,
            maxVehicleWidthCm: item.maxVehicleWidthCm,
            maxVehicleHeightCm: item.maxVehicleHeightCm,
            accessRules: item.accessRules,
            restrictions: item.restrictions,
            description: item.description,
          },
        },
      ];
    });
  } catch {
    return [];
  }
}
