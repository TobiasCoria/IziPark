import {
  Camera,
  Map,
  Marker,
  type CameraRef,
  type StyleSpecification,
} from "@maplibre/maplibre-react-native";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "../components";
import type { Destination, ParkingOption } from "./fixtures";
import { colors, radii, spacing } from "../theme";

const openStreetMapStyle: StyleSpecification = {
  version: 8,
  sources: {
    openstreetmap: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "openstreetmap-raster",
      type: "raster",
      source: "openstreetmap",
    },
  ],
};

const FIT_PADDING = { top: 52, right: 64, bottom: 54, left: 36 };
const SELECTED_FIT_PADDING = { top: 36, right: 64, bottom: 126, left: 36 };

interface ParkingResultsMapProps {
  destination: Destination;
  options: readonly ParkingOption[];
}

interface SelectedPoint {
  title: string;
  category: string;
  address: string;
  note: string;
  distanceMeters?: number;
}

export function ParkingResultsMap({
  destination,
  options,
}: ParkingResultsMapProps) {
  const mappedOptions = options.filter((option) => !option.locationApproximate);
  const points = [destination, ...mappedOptions];
  const bounds = getBounds(points);
  const cameraRef = useRef<CameraRef>(null);
  const [mapZoom, setMapZoom] = useState(getZoom(points));
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(
    null,
  );

  const zoomBy = (amount: number) => {
    const nextZoom = Math.min(18, Math.max(10, mapZoom + amount));
    setMapZoom(nextZoom);
    cameraRef.current?.zoomTo(nextZoom, { duration: 220 });
  };

  const fitAllResults = () => {
    setSelectedPoint(null);
    cameraRef.current?.fitBounds(bounds, {
      padding: FIT_PADDING,
      duration: 450,
    });
  };

  const selectPoint = (
    point: SelectedPoint,
    longitude: number,
    latitude: number,
  ) => {
    setSelectedPoint(point);
    const focusPoints =
      point.category === "Destino de búsqueda"
        ? points
        : [destination, { latitude, longitude }];
    cameraRef.current?.fitBounds(getBounds(focusPoints), {
      padding: SELECTED_FIT_PADDING,
      duration: 350,
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.mapFrame}>
        <Map
          androidView="texture"
          mapStyle={openStreetMapStyle}
          onRegionDidChange={(event) => setMapZoom(event.nativeEvent.zoom)}
          style={styles.map}
        >
          <Camera
            ref={cameraRef}
            initialViewState={{ bounds, padding: FIT_PADDING }}
            maxZoom={18}
            minZoom={10}
          />
          <Marker
            id="destination"
            lngLat={[destination.longitude, destination.latitude]}
            anchor="bottom"
            onPress={() =>
              selectPoint(
                {
                  title: destination.name,
                  category: "Destino de búsqueda",
                  address: destination.area,
                  note: "Punto de referencia para ubicar los estacionamientos.",
                },
                destination.longitude,
                destination.latitude,
              )
            }
          >
            <View style={styles.destinationMarkerWrap}>
              <View style={styles.destinationLabel}>
                <AppText
                  color="onPrimary"
                  variant="caption"
                  style={styles.destinationLabelText}
                >
                  DESTINO
                </AppText>
              </View>
              <View style={styles.destinationMarkerHalo}>
                <View style={styles.destinationMarkerCore} />
              </View>
            </View>
          </Marker>
          {mappedOptions.map((option) => (
            <Marker
              key={option.id}
              id={option.id}
              lngLat={[option.longitude, option.latitude]}
              onPress={() =>
                selectPoint(
                  {
                    title: option.title,
                    category: option.osmElement
                      ? "OSM · Estacionamiento tradicional"
                      : option.dataSource === "host"
                        ? "Anfitrión · publicación demo"
                        : option.dataSource === "catalog"
                          ? "Catálogo Izipark · informativo"
                          : "DEMO · Cochera ficticia",
                    address: option.address,
                    note: option.osmElement
                      ? `Registro ${option.osmElement.type} ${option.osmElement.id} · disponibilidad sin confirmar`
                      : option.dataSource
                        ? "No se muestra un pin exacto: la ubicación requiere verificación"
                        : "Ubicación ficticia · sin disponibilidad real",
                    distanceMeters: option.destinationDistanceMeters,
                  },
                  option.longitude,
                  option.latitude,
                )
              }
            >
              <View
                style={
                  option.osmElement
                    ? styles.osmParkingMarker
                    : styles.parkingMarker
                }
              />
            </Marker>
          ))}
        </Map>

        <View pointerEvents="box-none" style={styles.controlLayer}>
          <View style={styles.zoomControls}>
            <MapControl
              label="Acercar el mapa"
              symbol="+"
              onPress={() => zoomBy(1)}
            />
            <View style={styles.controlDivider} />
            <MapControl
              label="Alejar el mapa"
              symbol="−"
              onPress={() => zoomBy(-1)}
            />
            <View style={styles.controlDivider} />
            <MapControl
              label="Encuadrar destino y estacionamientos"
              symbol="◎"
              onPress={fitAllResults}
            />
          </View>

          {selectedPoint ? (
            <View style={styles.selectedCard}>
              <View style={styles.selectedCopy}>
                <AppText color="primary" variant="caption" numberOfLines={1}>
                  {selectedPoint.category}
                </AppText>
                <AppText variant="label" numberOfLines={1}>
                  {selectedPoint.title}
                </AppText>
                <AppText color="muted" variant="caption" numberOfLines={1}>
                  {selectedPoint.address}
                  {selectedPoint.distanceMeters !== undefined
                    ? ` · ${formatDistance(selectedPoint.distanceMeters)}`
                    : ""}
                </AppText>
                <AppText color="muted" variant="caption" numberOfLines={1}>
                  {selectedPoint.note}
                </AppText>
              </View>
              <Pressable
                accessibilityLabel="Cerrar información del marcador"
                accessibilityRole="button"
                onPress={() => setSelectedPoint(null)}
                hitSlop={8}
                style={styles.closeButton}
              >
                <AppText color="muted" variant="label">
                  ×
                </AppText>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.legend}>
        <AppText variant="label">Mapa ilustrativo</AppText>
        <AppText color="muted" variant="caption">
          © OpenStreetMap contributors. Los registros de OSM pueden estar
          desactualizados y no confirman disponibilidad.
        </AppText>
      </View>
    </View>
  );
}

interface MapControlProps {
  label: string;
  symbol: string;
  onPress: () => void;
}

function MapControl({ label, symbol, onPress }: MapControlProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.controlButton,
        pressed && styles.controlButtonPressed,
      ]}
    >
      <AppText color="onPrimary" variant="title" style={styles.controlSymbol}>
        {symbol}
      </AppText>
    </Pressable>
  );
}

function getBounds(
  points: readonly Pick<Destination, "latitude" | "longitude">[],
): [number, number, number, number] {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  return [
    Math.min(...longitudes),
    Math.min(...latitudes),
    Math.max(...longitudes),
    Math.max(...latitudes),
  ];
}

function getZoom(
  points: readonly Pick<Destination, "latitude" | "longitude">[],
): number {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const latitudeSpanKm =
    (Math.max(...latitudes) - Math.min(...latitudes)) * 111;
  const longitudeSpanKm =
    (Math.max(...longitudes) - Math.min(...longitudes)) * 93;
  const largestSpanKm = Math.max(latitudeSpanKm, longitudeSpanKm);

  if (largestSpanKm > 3) return 12;
  if (largestSpanKm > 1.5) return 13;
  return 14;
}

function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1_000) {
    return `≈ ${distanceMeters} m`;
  }

  return `≈ ${(distanceMeters / 1_000).toFixed(1)} km`;
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  mapFrame: {
    position: "relative",
    height: 320,
  },
  map: {
    height: "100%",
    width: "100%",
  },
  destinationMarkerWrap: {
    alignItems: "center",
    gap: spacing.xs,
  },
  destinationLabel: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.full,
    backgroundColor: "#B45309",
    elevation: 3,
  },
  destinationLabelText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  destinationMarkerHalo: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: 18,
    backgroundColor: "#FDE7C7",
    elevation: 4,
  },
  destinationMarkerCore: {
    width: 17,
    height: 17,
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: 9,
    backgroundColor: "#D97706",
  },
  parkingMarker: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
  },
  osmParkingMarker: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: "#2874A6",
  },
  controlLayer: {
    ...StyleSheet.absoluteFill,
    justifyContent: "space-between",
    padding: spacing.sm,
  },
  zoomControls: {
    alignSelf: "flex-end",
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: colors.primaryPressed,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    elevation: 4,
  },
  controlButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  controlButtonPressed: {
    backgroundColor: colors.primaryPressed,
  },
  controlSymbol: {
    fontSize: 24,
    lineHeight: 28,
  },
  controlDivider: {
    height: 1,
    backgroundColor: colors.primaryMuted,
  },
  selectedCard: {
    minHeight: 82,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    elevation: 4,
  },
  selectedCopy: {
    flex: 1,
    gap: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  legend: {
    gap: spacing.xs,
    padding: spacing.md,
  },
});
