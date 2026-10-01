export type HealthStatus = "ok";

export interface HealthResponse {
  service: "easypark-api";
  status: HealthStatus;
}

export type ParkingSupplyKind =
  | "private_space"
  | "traditional_parking"
  | "street_recommendation";

export interface ParkingOptionSummary {
  id: string;
  kind: ParkingSupplyKind;
  title: string;
  destinationDistanceMeters: number;
}
