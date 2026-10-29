import {
  Camera,
  Map,
  Marker,
  type StyleSpecification,
} from "@maplibre/maplibre-react-native";
import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Pressable, StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
  Surface,
} from "../components";
import { destinations, type Destination } from "../home/fixtures";
import { colors, radii, spacing } from "../theme";
import type { DemoHostSpot, DemoSpotStatus } from "./demoHostSpots";
import { loadDemoHostSpots } from "./demoHostSpots";
import type { RootStackScreenProps } from "./types";

const mapStyle: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm-raster", type: "raster", source: "osm" }],
};

interface GaragePin {
  spot: DemoHostSpot;
  longitude: number;
  latitude: number;
}

export function HostHomeScreen({
  navigation,
}: RootStackScreenProps<"HostHome">) {
  const { session, configured, emailConfigured } = useAuth();
  const [spots, setSpots] = useState<DemoHostSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const greeting =
    typeof session?.user.user_metadata?.first_name === "string"
      ? session.user.user_metadata.first_name
      : "anfitrión";

  useFocusEffect(
    useCallback(() => {
      if (!session?.user.id) {
        setLoading(false);
        return;
      }
      let active = true;
      setLoading(true);
      void loadDemoHostSpots()
        .then((all) => {
          if (active) {
            const owned = all.filter(
              (spot) =>
                spot.ownerId === session.user.id && spot.source === "host",
            );
            setSpots(owned);
            setSelectedSpotId((current) =>
              owned.some((spot) => spot.id === current)
                ? current
                : (owned[0]?.id ?? null),
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [session?.user.id]),
  );

  if (!session) {
    return (
      <Screen scrollable contentStyle={styles.content}>
        <View style={styles.brandRow}>
          <BrandMark />
          <AppText variant="label">IZIPARK · ANFITRIÓN</AppText>
        </View>
        <Surface elevated style={styles.hero}>
          <AppText color="onPrimary" variant="caption">
            ESPACIO PARA ANFITRIONES
          </AppText>
          <AppText color="onPrimary" variant="display">
            Tu garage, bajo tu control.
          </AppText>
          <AppText color="onPrimaryMuted">
            Creá tu acceso de anfitrión o iniciá sesión para publicar y
            administrar cocheras.
          </AppText>
        </Surface>
        <Surface style={styles.notice}>
          <AppText variant="bodyStrong">
            Un espacio separado del recorrido cliente
          </AppText>
          <AppText color="muted" variant="caption">
            Acá vas a completar tus datos, publicar un garage y seguir la
            revisión. El flujo actual es de demostración.
          </AppText>
        </Surface>
        <Surface style={styles.authCard}>
          <AppText variant="title">Ya tengo cuenta</AppText>
          <AppText color="muted" variant="caption">
            Iniciá sesión para administrar tus publicaciones.
          </AppText>
          {emailConfigured ? (
            <Action
              label="Iniciar sesión con email"
              onPress={() =>
                navigation.navigate("EmailAuth", {
                  mode: "sign-in",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
          {configured ? (
            <Action
              label="Iniciar sesión con celular"
              variant={emailConfigured ? "secondary" : "primary"}
              onPress={() =>
                navigation.navigate("PhoneAuth", {
                  mode: "sign-in",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
        </Surface>
        <Surface style={styles.authCard}>
          <AppText variant="title">Crear cuenta de anfitrión</AppText>
          <AppText color="muted" variant="caption">
            Registrate para cargar tu garage y enviarlo a revisión.
          </AppText>
          {emailConfigured ? (
            <Action
              label="Crear cuenta con email"
              variant="secondary"
              onPress={() =>
                navigation.navigate("EmailAuth", {
                  mode: "sign-up",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
          {configured ? (
            <Action
              label="Crear cuenta con celular"
              variant="secondary"
              onPress={() =>
                navigation.navigate("PhoneAuth", {
                  mode: "sign-up",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
          {!configured && !emailConfigured ? (
            <AppText color="muted" variant="caption">
              No hay métodos de autenticación configurados en este entorno.
            </AppText>
          ) : null}
        </Surface>
        <Action
          label="Volver a cliente"
          variant="secondary"
          onPress={() => navigation.navigate("Welcome")}
        />
      </Screen>
    );
  }

  const pins = useMemo(() => spots.map(toApproximatePin), [spots]);
  const pendingCount = spots.filter(
    (spot) =>
      spot.status === "in_review" || spot.status === "changes_requested",
  ).length;
  const publishedCount = spots.filter(
    (spot) => spot.status === "approved",
  ).length;
  const attentionCount = spots.filter(
    (spot) => spot.status === "changes_requested",
  ).length;
  const selectedPin =
    pins.find((pin) => pin.spot.id === selectedSpotId) ?? null;

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label">IZIPARK · ANFITRIÓN</AppText>
      </View>
      <Surface elevated style={styles.hero}>
        <AppText color="onPrimary" variant="caption">
          CENTRO DE ANFITRIÓN
        </AppText>
        <AppText color="onPrimary" variant="display">
          Hola, {greeting}.
        </AppText>
        <AppText color="onPrimaryMuted">
          Administrá tus publicaciones y seguí cada paso de revisión desde un
          solo lugar.
        </AppText>
      </Surface>
      <View style={styles.metricsRow}>
        <Metric
          label="Publicados"
          count={loading ? "—" : String(publishedCount)}
        />
        <Metric
          label="En revisión"
          count={loading ? "—" : String(pendingCount)}
        />
        <Metric
          label="Con cambios"
          count={loading ? "—" : String(attentionCount)}
        />
      </View>

      <Surface style={styles.mapCard}>
        <View style={styles.sectionHeading}>
          <View style={styles.headingCopy}>
            <AppText variant="title">Mis garages</AppText>
            <AppText color="muted" variant="caption">
              {spots.length
                ? `${spots.length} ${spots.length === 1 ? "publicación" : "publicaciones"}`
                : "Ubicaciones de tus publicaciones"}
            </AppText>
          </View>
          {spots.length ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate("HostSetup")}
            >
              <AppText color="primary" variant="label">
                Ver lista
              </AppText>
            </Pressable>
          ) : null}
        </View>
        {loading ? (
          <View style={styles.emptyMap}>
            <AppText color="muted">Cargando garages…</AppText>
          </View>
        ) : spots.length ? (
          <>
            <View style={styles.mapFrame}>
              <Map mapStyle={mapStyle} style={styles.map}>
                <Camera
                  initialViewState={{
                    bounds: getPinBounds(pins),
                    padding: { top: 36, right: 36, bottom: 36, left: 36 },
                  }}
                  maxZoom={16}
                  minZoom={10}
                />
                {pins.map((pin) => (
                  <Marker
                    key={pin.spot.id}
                    id={pin.spot.id}
                    lngLat={[pin.longitude, pin.latitude]}
                    onPress={() => setSelectedSpotId(pin.spot.id)}
                  >
                    <View
                      style={[
                        styles.pin,
                        { backgroundColor: statusColor(pin.spot.status) },
                      ]}
                    >
                      <AppIcon
                        name="garage"
                        size={16}
                        color={colors.onPrimary}
                      />
                    </View>
                  </Marker>
                ))}
              </Map>
              <View pointerEvents="none" style={styles.attribution}>
                <AppText color="muted" variant="caption">
                  © OpenStreetMap
                </AppText>
              </View>
              {selectedPin ? (
                <View style={styles.mapInfo}>
                  <View style={styles.mapInfoCopy}>
                    <AppText color="primary" variant="caption">
                      {statusLabel(selectedPin.spot.status)} · ubicación
                      aproximada
                    </AppText>
                    <AppText variant="label" numberOfLines={1}>
                      {selectedPin.spot.garageName}
                    </AppText>
                    <AppText color="muted" variant="caption" numberOfLines={1}>
                      {selectedPin.spot.address}, {selectedPin.spot.locality}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ver publicaciones"
                    onPress={() => navigation.navigate("HostSetup")}
                    style={styles.infoArrow}
                  >
                    <AppIcon
                      name="arrow-right"
                      size={18}
                      color={colors.primary}
                    />
                  </Pressable>
                </View>
              ) : null}
            </View>
            <AppText color="muted" variant="caption">
              Pines orientativos según la referencia de cada garage; todavía no
              se guarda una ubicación exacta. Tocá un pin para ver sus datos.
            </AppText>
          </>
        ) : (
          <View style={styles.emptyMap}>
            <View style={styles.emptyIcon}>
              <AppIcon name="garage" size={24} color={colors.primary} />
            </View>
            <AppText variant="label">Todavía no publicaste un garage</AppText>
            <AppText color="muted" variant="caption" style={styles.emptyCopy}>
              Cuando cargues una publicación, vas a poder verla en este mapa y
              consultar su estado.
            </AppText>
            <Action
              label="Agregar mi primer garage"
              onPress={() => navigation.navigate("HostSetup")}
            />
          </View>
        )}
      </Surface>

      <Surface style={styles.primaryCard}>
        <AppText variant="title">Tus espacios</AppText>
        <AppText color="muted" variant="caption">
          Creá una publicación o administrá las que ya cargaste. Solo las
          aprobadas aparecen en el catálogo informativo de la demo.
        </AppText>
        <Action
          label="Nueva publicación"
          onPress={() => navigation.navigate("HostSetup")}
        />
        <Action
          label="Administrar publicaciones"
          variant="secondary"
          onPress={() => navigation.navigate("HostSetup")}
        />
      </Surface>
      <Surface style={styles.notice}>
        <AppText variant="label">Estados de la publicación</AppText>
        <AppText color="muted" variant="caption">
          Borrador · En revisión · Necesita cambios · Aprobada · Pausada ·
          Archivada
        </AppText>
        <AppText color="muted" variant="caption">
          Aprobación, identidad y disponibilidad son simuladas; no habilitan
          reservas ni cobros reales.
        </AppText>
      </Surface>
    </Screen>
  );
}

function toApproximatePin(spot: DemoHostSpot): GaragePin {
  const reference: Destination =
    destinations.find((item) => item.id === spot.referenceDestinationId) ??
    destinations[0]!;
  const hash = [...spot.id].reduce(
    (value, char) => value + char.charCodeAt(0),
    0,
  );
  const angle = (hash % 360) * (Math.PI / 180);
  const distance = Math.max(
    75,
    Math.min(spot.destinationDistanceMeters || 250, 900),
  );
  const latitude = reference.latitude + (distance * Math.cos(angle)) / 111_320;
  const longitude =
    reference.longitude +
    (distance * Math.sin(angle)) /
      (111_320 * Math.cos((reference.latitude * Math.PI) / 180));
  return { spot, latitude, longitude };
}

function getPinBounds(
  pins: readonly GaragePin[],
): [number, number, number, number] {
  const latitudes = pins.map((pin) => pin.latitude);
  const longitudes = pins.map((pin) => pin.longitude);
  if (pins.length === 1) {
    const pin = pins[0]!;
    const delta = 0.003;
    return [
      pin.longitude - delta,
      pin.latitude - delta,
      pin.longitude + delta,
      pin.latitude + delta,
    ];
  }
  return [
    Math.min(...longitudes),
    Math.min(...latitudes),
    Math.max(...longitudes),
    Math.max(...latitudes),
  ];
}

function statusLabel(status: DemoSpotStatus) {
  return {
    draft: "Borrador",
    in_review: "En revisión",
    changes_requested: "Necesita cambios",
    approved: "Aprobado",
    paused: "Pausado",
    archived: "Archivado",
  }[status];
}

function statusColor(status: DemoSpotStatus) {
  return status === "approved"
    ? colors.primary
    : status === "changes_requested"
      ? colors.accentStrong
      : colors.textMuted;
}

function Metric({ label, count }: { label: string; count: string }) {
  return (
    <Surface style={styles.metric}>
      <AppText color="primary" variant="display">
        {count}
      </AppText>
      <AppText color="muted" variant="caption">
        {label}
      </AppText>
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  hero: {
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  primaryCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.primaryMuted,
  },
  authCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  metricsRow: { flexDirection: "row", gap: spacing.sm },
  metric: {
    flex: 1,
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.resultCard,
  },
  mapCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  headingCopy: { flex: 1, gap: spacing.xs },
  mapFrame: {
    height: 245,
    overflow: "hidden",
    borderRadius: radii.lg,
    backgroundColor: colors.primaryMuted,
  },
  map: { flex: 1 },
  pin: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: radii.full,
    elevation: 4,
  },
  attribution: {
    position: "absolute",
    right: spacing.xs,
    top: spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  mapInfo: {
    position: "absolute",
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    elevation: 4,
  },
  mapInfoCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  infoArrow: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  emptyMap: {
    minHeight: 210,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryMuted,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  emptyCopy: { textAlign: "center" },
});
