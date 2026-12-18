import type { ParkingOption } from "./fixtures";

export function canOpenParkingInMaps(option: ParkingOption): boolean {
  const hasValidCoordinates =
    Number.isFinite(option.latitude) &&
    Number.isFinite(option.longitude) &&
    option.latitude >= -90 &&
    option.latitude <= 90 &&
    option.longitude >= -180 &&
    option.longitude <= 180;

  return Boolean(!option.locationApproximate && hasValidCoordinates);
}

export function getParkingMapUrl(option: ParkingOption): string | null {
  if (!canOpenParkingInMaps(option)) return null;

  const { latitude, longitude } = option;
  const query = encodeURIComponent(`${latitude},${longitude} (${option.title})`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}
