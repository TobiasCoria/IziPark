import type { ParkingOptionSummary } from "@easypark/contracts";

export interface Destination {
  id: string;
  name: string;
  area: string;
  searchTerms: readonly string[];
}

export interface ParkingOption extends ParkingOptionSummary {
  destinationId: string;
  address: string;
  note: string;
}

export const destinations: readonly Destination[] = [
  {
    id: "plaza-italia",
    name: "Plaza Italia",
    area: "Palermo, Buenos Aires",
    searchTerms: ["Palermo", "Plaza Italia Palermo"],
  },
  {
    id: "obelisco",
    name: "Obelisco",
    area: "San Nicolás, Buenos Aires",
    searchTerms: ["9 de Julio", "Microcentro"],
  },
  {
    id: "plaza-serrano",
    name: "Plaza Serrano",
    area: "Palermo, Buenos Aires",
    searchTerms: ["Plazoleta Julio Cortázar", "Palermo Soho"],
  },
] as const;

export const parkingOptions: readonly ParkingOption[] = [
  {
    id: "private-palermo-courtyard",
    destinationId: "plaza-italia",
    title: "Palermo courtyard space",
    address: "Fictitious address near Plaza Italia",
    destinationDistanceMeters: 180,
    kind: "private_space",
    note: "Covered demo space for a compact vehicle.",
  },
  {
    id: "traditional-borges-garage",
    destinationId: "plaza-italia",
    title: "Borges parking guidance",
    address: "Fictitious location on Borges Street",
    destinationDistanceMeters: 320,
    kind: "traditional_parking",
    note: "Operator details and access are illustrative only.",
  },
  {
    id: "street-thames-guidance",
    destinationId: "plaza-italia",
    title: "Thames street guidance",
    address: "Fictitious reference area on Thames Street",
    destinationDistanceMeters: 460,
    kind: "street_recommendation",
    note: "Always verify signs, restrictions, and local rules on arrival.",
  },
  {
    id: "private-central-garage",
    destinationId: "obelisco",
    title: "Central private garage",
    address: "Fictitious address near the Obelisco",
    destinationDistanceMeters: 210,
    kind: "private_space",
    note: "Indoor demo space with an illustrative vehicle-height limit.",
  },
  {
    id: "traditional-corrientes-parking",
    destinationId: "obelisco",
    title: "Corrientes parking guidance",
    address: "Fictitious location on Corrientes Avenue",
    destinationDistanceMeters: 290,
    kind: "traditional_parking",
    note: "Opening hours and operator terms must be checked externally.",
  },
  {
    id: "private-soho-driveway",
    destinationId: "plaza-serrano",
    title: "Soho private driveway",
    address: "Fictitious address near Plaza Serrano",
    destinationDistanceMeters: 140,
    kind: "private_space",
    note: "Uncovered demo space for a standard-size vehicle.",
  },
  {
    id: "street-serrano-guidance",
    destinationId: "plaza-serrano",
    title: "Serrano street guidance",
    address: "Fictitious reference area near Plaza Serrano",
    destinationDistanceMeters: 260,
    kind: "street_recommendation",
    note: "Always verify signs, restrictions, and local rules on arrival.",
  },
] as const;
