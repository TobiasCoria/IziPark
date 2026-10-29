import type { ParkingOption } from "../home/fixtures";
import { destinations } from "../home/fixtures";
import type { DemoHostSpot } from "./demoHostSpots";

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
      accessRules: spot.accessRules,
      restrictions: spot.restrictions,
      description: spot.description,
    },
  };
}

export function isPublishedSpot(spot: DemoHostSpot) {
  return spot.status === "approved";
}
