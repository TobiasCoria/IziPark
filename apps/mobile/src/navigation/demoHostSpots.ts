import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../auth/supabase";

export type DemoSpotStatus =
  | "draft"
  | "in_review"
  | "changes_requested"
  | "approved"
  | "paused"
  | "archived";
export type DemoSpotListingMode = "reservable" | "informational";
export interface DemoHostSpot {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerLastName: string;
  contactEmail: string;
  identityCheck: "demo_format_only" | "not_applicable";
  demoPhotos?: { entry: boolean; parkingArea: boolean };
  garageName: string;
  address: string;
  locality: string;
  referenceDestinationId: string;
  destinationDistanceMeters: number;
  garageType: "private" | "traditional";
  covered: "covered" | "open";
  maxVehicleLengthCm?: number | null;
  maxVehicleWidthCm?: number | null;
  maxVehicleHeightCm?: number | null;
  dimensionsSource?: "host_reported" | "unverified";
  capacity: string;
  schedule: string;
  hourlyRate: string;
  weeklyRate: string;
  accessRules: string;
  restrictions: string;
  description: string;
  status: DemoSpotStatus;
  listingMode?: DemoSpotListingMode;
  reviewNote?: string;
  source: "host" | "catalog";
  updatedAt: string;
  storage?: "supabase";
  location?: { latitude: number; longitude: number };
  availableSpaces?: number | null;
  availabilityUpdatedAt?: string | null;
}

interface ParkingSpaceRow {
  id: string;
  owner_id: string;
  garage_name: string;
  address: string;
  locality: string;
  reference_destination_id: string;
  destination_distance_meters: number;
  garage_type: "private" | "traditional";
  covered: "covered" | "open";
  max_vehicle_length_cm?: number | null;
  max_vehicle_width_cm?: number | null;
  max_vehicle_height_cm?: number | null;
  dimensions_source?: "host_reported" | "unverified";
  capacity: number;
  schedule: string;
  hourly_rate_ars: number | null;
  weekly_rate_ars: number | null;
  access_rules: string;
  restrictions: string;
  description: string;
  status: DemoSpotStatus;
  listing_mode: DemoSpotListingMode;
  review_note?: string;
  updated_at: string;
  latitude?: number | null;
  longitude?: number | null;
  available_spaces?: number | null;
  availability_updated_at?: string | null;
}

const storageKey = "izipark:demo-host-spots";

export async function loadDemoHostSpots(): Promise<DemoHostSpot[]> {
  const localSpots = await loadLocalDemoHostSpots();
  if (!supabase) return localSpots;
  try {
    const { data, error } = await supabase
      .from("parking_spaces")
      .select("*")
      .order("updated_at", { ascending: false });
    if (error) return localSpots;
    const remoteSpots = (data as ParkingSpaceRow[]).map(toDemoHostSpot);
    const remoteIds = new Set(remoteSpots.map(({ id }) => id));
    return [
      ...remoteSpots,
      ...localSpots.filter(({ id }) => !remoteIds.has(id)),
    ];
  } catch {
    return localSpots;
  }
}

export async function loadLocalDemoHostSpots(): Promise<DemoHostSpot[]> {
  const stored = await AsyncStorage.getItem(storageKey);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter(isDemoHostSpot) : [];
  } catch {
    return [];
  }
}

export async function saveDemoHostSpots(spots: DemoHostSpot[]): Promise<void> {
  await AsyncStorage.setItem(
    storageKey,
    JSON.stringify(spots.filter((spot) => spot.storage !== "supabase")),
  );
}

export async function createHostParkingSpace(
  spot: DemoHostSpot,
): Promise<DemoHostSpot> {
  if (!supabase) throw new Error("Supabase no está configurado para la app.");
  const { data, error } = await supabase
    .from("parking_spaces")
    .insert(toParkingSpaceInsert(spot))
    .select("*")
    .single();
  if (error) throw error;
  return {
    ...toDemoHostSpot(data as ParkingSpaceRow),
    ...localOnlyHostFields(spot),
  };
}

export async function updateHostParkingSpace(
  spot: DemoHostSpot,
): Promise<DemoHostSpot> {
  if (!supabase) throw new Error("Supabase no está configurado para la app.");
  const { data, error } = await supabase
    .from("parking_spaces")
    .update(toParkingSpaceUpdate(spot))
    .eq("id", spot.id)
    .select("*")
    .single();
  if (error) throw error;
  return {
    ...toDemoHostSpot(data as ParkingSpaceRow),
    ...localOnlyHostFields(spot),
  };
}

export async function updateHostParkingSpaceStatus(
  id: string,
  status: DemoSpotStatus,
): Promise<void> {
  if (!supabase) throw new Error("Supabase no está configurado para la app.");
  const { error } = await supabase
    .from("parking_spaces")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function reportHostParkingAvailability(
  id: string,
  availableSpaces: number,
): Promise<void> {
  if (!supabase) throw new Error("Supabase no está configurado para la app.");
  if (!Number.isInteger(availableSpaces) || availableSpaces < 0) {
    throw new Error("Indicá un número válido de lugares libres.");
  }
  const { error } = await supabase.rpc("report_host_parking_availability", {
    target_space_id: id,
    reported_available_spaces: availableSpaces,
  });
  if (error) throw error;
}

function toParkingSpaceInsert(spot: DemoHostSpot) {
  return {
    owner_id: spot.ownerId,
    garage_name: spot.garageName.trim(),
    address: spot.address.trim(),
    locality: spot.locality.trim(),
    reference_destination_id: spot.referenceDestinationId,
    destination_distance_meters: spot.destinationDistanceMeters,
    garage_type: spot.garageType,
    covered: spot.covered,
    max_vehicle_length_cm: spot.maxVehicleLengthCm,
    max_vehicle_width_cm: spot.maxVehicleWidthCm,
    max_vehicle_height_cm: spot.maxVehicleHeightCm,
    capacity: Number(spot.capacity),
    schedule: spot.schedule.trim(),
    hourly_rate_ars: Number(spot.hourlyRate),
    weekly_rate_ars: Number(spot.weeklyRate),
    access_rules: spot.accessRules.trim(),
    restrictions: spot.restrictions.trim(),
    description: spot.description.trim(),
    status: spot.status,
    listing_mode: spot.listingMode ?? "informational",
    latitude: spot.location?.latitude ?? null,
    longitude: spot.location?.longitude ?? null,
  };
}

function toParkingSpaceUpdate(spot: DemoHostSpot) {
  const values = toParkingSpaceInsert(spot);
  return {
    garage_name: values.garage_name,
    address: values.address,
    locality: values.locality,
    reference_destination_id: values.reference_destination_id,
    destination_distance_meters: values.destination_distance_meters,
    garage_type: values.garage_type,
    covered: values.covered,
    max_vehicle_length_cm: values.max_vehicle_length_cm,
    max_vehicle_width_cm: values.max_vehicle_width_cm,
    max_vehicle_height_cm: values.max_vehicle_height_cm,
    capacity: values.capacity,
    schedule: values.schedule,
    hourly_rate_ars: values.hourly_rate_ars,
    weekly_rate_ars: values.weekly_rate_ars,
    access_rules: values.access_rules,
    restrictions: values.restrictions,
    description: values.description,
    status: values.status,
    listing_mode: values.listing_mode,
    latitude: values.latitude,
    longitude: values.longitude,
    updated_at: spot.updatedAt,
  };
}

function toDemoHostSpot(row: ParkingSpaceRow): DemoHostSpot {
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: "",
    ownerLastName: "",
    contactEmail: "",
    identityCheck: "not_applicable",
    garageName: row.garage_name,
    address: row.address,
    locality: row.locality,
    referenceDestinationId: row.reference_destination_id,
    destinationDistanceMeters: row.destination_distance_meters,
    garageType: row.garage_type,
    covered: row.covered,
    maxVehicleLengthCm: row.max_vehicle_length_cm ?? null,
    maxVehicleWidthCm: row.max_vehicle_width_cm ?? null,
    maxVehicleHeightCm: row.max_vehicle_height_cm ?? null,
    dimensionsSource: row.dimensions_source ?? "unverified",
    capacity: String(row.capacity),
    schedule: row.schedule,
    hourlyRate: row.hourly_rate_ars === null ? "" : String(row.hourly_rate_ars),
    weeklyRate: row.weekly_rate_ars === null ? "" : String(row.weekly_rate_ars),
    accessRules: row.access_rules,
    restrictions: row.restrictions,
    description: row.description,
    status: row.status,
    listingMode: row.listing_mode,
    reviewNote: row.review_note ?? "",
    source: "host",
    updatedAt: row.updated_at,
    storage: "supabase",
    ...(typeof row.latitude === "number" && typeof row.longitude === "number"
      ? { location: { latitude: row.latitude, longitude: row.longitude } }
      : {}),
    availableSpaces: row.available_spaces ?? null,
    availabilityUpdatedAt: row.availability_updated_at ?? null,
  };
}

function localOnlyHostFields(spot: DemoHostSpot) {
  return {
    ownerName: spot.ownerName,
    ownerLastName: spot.ownerLastName,
    contactEmail: spot.contactEmail,
    identityCheck: spot.identityCheck,
    demoPhotos: spot.demoPhotos,
    storage: "supabase" as const,
  };
}

export function isDemoHostSpot(value: unknown): value is DemoHostSpot {
  if (typeof value !== "object" || value === null) return false;
  const spot = value as Partial<DemoHostSpot>;
  return (
    typeof spot.id === "string" &&
    typeof spot.ownerId === "string" &&
    typeof spot.garageName === "string" &&
    typeof spot.address === "string" &&
    typeof spot.referenceDestinationId === "string" &&
    typeof spot.destinationDistanceMeters === "number" &&
    typeof spot.status === "string" &&
    typeof spot.source === "string"
  );
}
