import MapView, { Marker, PROVIDER_GOOGLE, type Region } from "react-native-maps";
import Constants from "expo-constants";
import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Platform, Pressable, StyleSheet, View } from "react-native";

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
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import type { DemoHostSpot, DemoSpotStatus } from "./demoHostSpots";
import { loadDemoHostSpots } from "./demoHostSpots";
import type { RootStackScreenProps } from "./types";

interface GaragePin {
  spot: DemoHostSpot;
  longitude: number;
  latitude: number;
}

export function HostHomeScreen({
  navigation,
}: RootStackScreenProps<"HostHome">) {
  const { darkMode } = useAppExperience();
  const { session } = useAuth();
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
        <Action label="Volver" variant="secondary" onPress={() => navigation.goBack()} />
        <View style={styles.brandRow}>
          <BrandMark />
          <AppText variant="label">IZIPARK</AppText>
        </View>
        <Surface elevated style={styles.hero}>
          <AppText color="onPrimary" variant="display">
            Tu cochera también puede ser un lugar para alguien.
          </AppText>
          <AppText color="onPrimaryMuted">
            Ingresá con tu cuenta Izipark y cargá los datos de tu cochera.
          </AppText>
        </Surface>
        <Action
          label="Continuar con mi cuenta"
          onPress={() =>
            navigation.navigate("CustomerAccess", {
              mode: "sign-in",
              afterAuthRoute: "HostSetup",
            })
          }
        />
        <Action
          label="Crear cuenta y publicar"
          variant="secondary"
          onPress={() =>
            navigation.navigate("CustomerAccess", {
              mode: "sign-up",
              afterAuthRoute: "HostSetup",
            })
          }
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
  const mapRegion = useMemo(() => getPinRegion(pins), [pins]);

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Action label="Volver" variant="secondary" onPress={() => navigation.goBack()} />
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label">IZIPARK · ANFITRIÓN</AppText>
      </View>
      <Surface elevated style={[styles.hero, darkMode && styles.heroDark]}>
        <AppText color="onPrimary" variant="caption">
          CENTRO DE ANFITRIÓN
        </AppText>
        <AppText color="onPrimary" variant="display">
          Hola, {greeting}.
        </AppText>
        <AppText color="onPrimaryMuted">
          Tus publicaciones, en un solo lugar.
        </AppText>
      </Surface>
      <View style={styles.metricsRow}>
        <Metric
          label="Publicados"
          icon="check"
          count={loading ? "—" : String(publishedCount)}
          darkMode={darkMode}
        />
        <Metric
          label="En revisión"
          icon="info"
          count={loading ? "—" : String(pendingCount)}
          darkMode={darkMode}
        />
        <Metric
          label="Con cambios"
          icon="close"
          count={loading ? "—" : String(attentionCount)}
          darkMode={darkMode}
        />
      </View>

      <Surface style={[styles.copilotGuide, darkMode && styles.copilotGuideDark]}>
        <View style={styles.copilotGuideHeading}>
          <View style={[styles.copilotGuideIcon, darkMode && styles.copilotGuideIconDark]}>
            <AppIcon name="microphone" size={18} color={colors.primary} />
          </View>
          <View style={styles.headingCopy}>
            <AppText variant="title">Copilot para tus garages</AppText>
            <AppText color="muted" variant="caption">Estados y próximos pasos</AppText>
          </View>
        </View>
        <Action
          label="Consultar"
          icon={<AppIcon name="arrow-right" size={16} color={colors.primary} />}
          variant="secondary"
          onPress={() =>
            navigation.navigate("Copilot", {
              hostMode: true,
              initialPrompt: "¿Qué tengo pendiente con mis garages?",
            })
          }
        />
      </Surface>

      <Surface style={[styles.mapCard, darkMode && styles.mapCardDark]}>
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
              <MapView
                provider={
                  Platform.OS === "android" || Constants.expoConfig?.extra?.googleMapsIosConfigured
                    ? PROVIDER_GOOGLE
                    : undefined
                }
                initialRegion={mapRegion}
                style={styles.map}
                toolbarEnabled={false}
                showsCompass
              >
                {pins.map((pin) => (
                  <Marker
                    key={pin.spot.id}
                    identifier={pin.spot.id}
                    coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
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
              </MapView>
            </View>
            {selectedPin ? (
              <View style={[styles.mapInfo, darkMode && styles.mapInfoDark]}>
                <View style={styles.mapInfoCopy}>
                  <AppText color="primary" variant="caption">
                    {statusLabel(selectedPin.spot.status)} · ubicación aproximada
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
                  <AppIcon name="arrow-right" size={18} color={colors.primary} />
                </Pressable>
              </View>
            ) : null}
            {!Constants.expoConfig?.extra?.googleMapsConfigured ? (
              <AppText color="muted" variant="caption">
                Configurá la clave de Google Maps para ver el mapa en Android.
              </AppText>
            ) : null}
            <AppText color="muted" variant="caption">
              Pines orientativos según la referencia de cada garage; todavía no
              se guarda una ubicación exacta. Tocá un pin para ver sus datos.
            </AppText>
          </>
        ) : (
          <View style={[styles.emptyMap, darkMode && styles.emptyMapDark]}>
            <View style={[styles.emptyIcon, darkMode && styles.emptyIconDark]}>
              <AppIcon name="garage" size={24} color={colors.primary} />
            </View>
            <AppText variant="label">Todavía no publicaste un garage</AppText>
            <Action
              label="Agregar garage"
              icon={<AppIcon name="garage" size={17} color={colors.onPrimary} />}
              onPress={() => navigation.navigate("HostSetup")}
            />
          </View>
        )}
      </Surface>

      <Surface style={[styles.primaryCard, darkMode && styles.primaryCardDark]}>
        <AppText variant="title">Tus espacios</AppText>
        <Action
          label="Nueva publicación"
          icon={<AppIcon name="garage" size={17} color={colors.onPrimary} />}
          onPress={() => navigation.navigate("HostSetup")}
        />
        <Action
          label="Administrar publicaciones"
          variant="secondary"
          onPress={() => navigation.navigate("HostSetup")}
        />
      </Surface>
      <Surface style={[styles.notice, darkMode && styles.noticeDark]}>
        <View style={styles.noticeRow}>
          <AppIcon name="info" size={17} color={darkMode ? darkColors.accent : colors.primary} />
          <AppText color="muted" variant="caption" style={styles.noticeCopy}>
            Estados de publicación · las plazas no se confirman automáticamente.
          </AppText>
        </View>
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

function getPinRegion(pins: readonly GaragePin[]): Region {
  if (pins.length === 0) {
    return {
      latitude: -32.9478125,
      longitude: -60.6303125,
      latitudeDelta: 0.04,
      longitudeDelta: 0.04,
    };
  }
  const latitudes = pins.map((pin) => pin.latitude);
  const longitudes = pins.map((pin) => pin.longitude);
  const latitudeSpan = Math.max(...latitudes) - Math.min(...latitudes);
  const longitudeSpan = Math.max(...longitudes) - Math.min(...longitudes);
  return {
    latitude: (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
    longitude: (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
    latitudeDelta: Math.max(0.004, latitudeSpan * 1.6),
    longitudeDelta: Math.max(0.004, longitudeSpan * 1.6),
  };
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

function Metric({ label, count, darkMode, icon }: { label: string; count: string; darkMode: boolean; icon: "garage" | "info" | "check" | "close" }) {
  return (
    <Surface style={[styles.metric, darkMode && styles.metricDark]}>
      <View style={styles.metricValueRow}>
        <AppIcon name={icon} size={14} color={darkMode ? darkColors.accent : colors.primary} />
        <AppText color="primary" variant="title">{count}</AppText>
      </View>
      <AppText color="muted" variant="caption">
        {label}
      </AppText>
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  hero: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  heroDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  primaryCard: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.resultCard },
  primaryCardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  copilotGuide: {
    gap: spacing.sm,
    padding: spacing.md,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  copilotGuideDark: {
    backgroundColor: darkColors.primaryMuted,
    borderColor: darkColors.primary,
  },
  copilotGuideHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  copilotGuideIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  copilotGuideIconDark: { backgroundColor: darkColors.surface },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.primaryMuted,
  },
  noticeDark: {
    backgroundColor: darkColors.surfaceMuted,
    borderColor: darkColors.border,
  },
  noticeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  noticeCopy: { flex: 1 },
  authCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  metricsRow: { flexDirection: "row", gap: spacing.sm },
  metric: {
    flex: 1,
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.resultCard,
  },
  metricDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  metricValueRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  mapCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  mapCardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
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
  mapInfoDark: {
    backgroundColor: darkColors.surface,
    borderColor: darkColors.resultCardBorder,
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
  emptyMapDark: { backgroundColor: darkColors.surfaceMuted },
  emptyIcon: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  emptyIconDark: { backgroundColor: darkColors.surface },
});
