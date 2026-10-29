import AsyncStorage from "@react-native-async-storage/async-storage";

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
}

const storageKey = "izipark:demo-host-spots";

export async function loadDemoHostSpots(): Promise<DemoHostSpot[]> {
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
  await AsyncStorage.setItem(storageKey, JSON.stringify(spots));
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
