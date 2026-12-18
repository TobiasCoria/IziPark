import { type ParkingOptionSummary } from "@izipark/contracts";

export interface Destination {
  id: string;
  name: string;
  area: string;
  searchTerms: readonly string[];
  latitude: number;
  longitude: number;
}

export interface ParkingOption extends ParkingOptionSummary {
  destinationId: string;
  address: string;
  note: string;
  latitude: number;
  longitude: number;
  osmElement?: { type: "node" | "way"; id: string };
  dataSource?: "host" | "catalog" | "google_places" | "verified_catalog";
  listingMode?: "reservable" | "informational";
  locationApproximate?: boolean;
  walkingDurationSeconds?: number;
  distanceSource?: "walking_route" | "straight_line";
  ratingSummary?: { average: number; count: number };
  hostDetails?: {
    capacity: string;
    schedule: string;
    hourlyRate: string;
    weeklyRate: string;
    covered: "covered" | "open";
    maxVehicleLengthCm?: number | null;
    maxVehicleWidthCm?: number | null;
    maxVehicleHeightCm?: number | null;
    accessRules: string;
    restrictions: string;
    description: string;
  };
  availabilityReport?: {
    availableSpaces?: number;
    reportedAt: string;
    capacity: number;
    fresh: boolean;
  };
}

// Destinations use the user's Rosario Plus Codes, resolved to coordinate cell
// centers. Demo options are offset sample points. OSM options represent mapped
// features, but their current operation and availability are not verified.
export const destinations: readonly Destination[] = [
  {
    id: "monumento-bandera",
    name: "Monumento a la Bandera",
    area: "Rosario, Santa Fe",
    searchTerms: ["Monumento Nacional a la Bandera", "Santa Fe 581", "3929+VV"],
    latitude: -32.9478125,
    longitude: -60.6303125,
  },
  {
    id: "estadio-marcelo-bielsa",
    name: "Estadio Marcelo Bielsa",
    area: "Rosario, Santa Fe",
    searchTerms: [
      "Coloso del Parque",
      "Newell's",
      "Av. Int. Morcillo 2501",
      "28VQ+HC",
    ],
    latitude: -32.9560625,
    longitude: -60.6614375,
  },
  {
    id: "riomio",
    name: "Río Mío",
    area: "Rosario, Santa Fe",
    searchTerms: [
      "Rio Mio Restaurant",
      "Riomío",
      "Arturo Illia 1890",
      "3983+PC",
    ],
    latitude: -32.9331875,
    longitude: -60.6464375,
  },
] as const;

export const parkingOptions: readonly ParkingOption[] = [
  {
    id: "osm-parking-corrientes",
    destinationId: "monumento-bandera",
    title: "Parking Corrientes",
    address: "Corrientes · Rosario",
    destinationDistanceMeters: 1_130,
    kind: "traditional_parking",
    note: "Referencia de mapa comunitario. Vigencia y operación no verificadas.",
    latitude: -32.9464,
    longitude: -60.64237,
    osmElement: { type: "node", id: "5810155053" },
  },
  {
    id: "osm-paraguay-parking",
    destinationId: "monumento-bandera",
    title: "Paraguay Parking",
    address: "Rosario, Santa Fe",
    destinationDistanceMeters: 1_260,
    kind: "traditional_parking",
    note: "Referencia de mapa comunitario. Vigencia y operación no verificadas.",
    latitude: -32.94272,
    longitude: -60.64221,
    osmElement: { type: "way", id: "276767014" },
  },
  {
    id: "osm-cartamarca",
    destinationId: "riomio",
    title: "Estacionamiento Cartamarca",
    address: "Catamarca · Rosario",
    destinationDistanceMeters: 600,
    kind: "traditional_parking",
    note: "Referencia de mapa comunitario. Vigencia y operación no verificadas.",
    latitude: -32.93858,
    longitude: -60.64729,
    osmElement: { type: "node", id: "5355902916" },
  },
  {
    id: "osm-pellegrini-parking",
    destinationId: "estadio-marcelo-bielsa",
    title: "Pellegrini Parking",
    address: "Rosario, Santa Fe",
    destinationDistanceMeters: 1_200,
    kind: "traditional_parking",
    note: "Referencia de mapa comunitario. Vigencia y operación no verificadas.",
    latitude: -32.95546,
    longitude: -60.64858,
    osmElement: { type: "way", id: "397523696" },
  },
  {
    id: "osm-virasoro",
    destinationId: "estadio-marcelo-bielsa",
    title: "Estacionamiento en Virasoro",
    address: "Virasoro · Rosario",
    destinationDistanceMeters: 2_300,
    kind: "traditional_parking",
    note: "Referencia de mapa comunitario. Vigencia y operación no verificadas.",
    latitude: -32.97011,
    longitude: -60.64319,
    osmElement: { type: "node", id: "11071228605" },
  },
  {
    id: "demo-monumento-01",
    destinationId: "monumento-bandera",
    title: "Cochera ficticia cerca del Monumento",
    address: "Ubicación inventada en la zona · Rosario",
    destinationDistanceMeters: 140,
    kind: "private_space",
    note: "Marcador de demostración; no representa una cochera real.",
    latitude: -32.9466,
    longitude: -60.6301,
  },
  {
    id: "demo-estadio-01",
    destinationId: "estadio-marcelo-bielsa",
    title: "Cochera ficticia cerca del estadio",
    address: "Ubicación inventada en la zona · Rosario",
    destinationDistanceMeters: 150,
    kind: "private_space",
    note: "Marcador de demostración; disponibilidad no confirmada.",
    latitude: -32.955,
    longitude: -60.6606,
  },
  {
    id: "demo-riomio-01",
    destinationId: "riomio",
    title: "Cochera ficticia cerca de Río Mío",
    address: "Ubicación inventada en la zona · Rosario",
    destinationDistanceMeters: 100,
    kind: "private_space",
    note: "Marcador de demostración; no representa una cochera real.",
    latitude: -32.93245,
    longitude: -60.64585,
  },
] as const;
