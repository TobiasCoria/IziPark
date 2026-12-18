import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Action, AppIcon, AppText, Entrance, Screen, Surface } from "../components";
import { parkingOptions } from "../home/fixtures";
import type { ParkingOption } from "../home/fixtures";
import { ParkingRatingSummary } from "../home/ParkingRatingSummary";
import {
  getAvailabilityReportNote,
  getDataSourcePresentation,
  getSupplyPresentation,
} from "../home/search";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import { DemoQuoteSection } from "./DemoQuoteSection";
import { useAuth } from "../auth/AuthProvider";
import { loadClientFavoriteIds, saveClientFavoriteIds } from "./clientFeedback";
import { loadParkingRatingSummary } from "./parkingRatings";
import { loadDemoHostSpots } from "./demoHostSpots";
import { loadApprovedHostCatalog, toParkingOption } from "./hostSpotCatalog";
import type { RootStackScreenProps } from "./types";

export function ParkingOptionDetailScreen({
  navigation,
  route,
}: RootStackScreenProps<"ParkingOptionDetail">) {
  const { darkMode } = useAppExperience();
  const providedOption = route.params.option;
  const staticOption = parkingOptions.find(
    ({ id }) => id === route.params.optionId,
  );
  const { session } = useAuth();
  const [isFavorite, setIsFavorite] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [ratingSummary, setRatingSummary] = useState<{
    average?: number;
    count: number;
  }>({ count: 0 });
  const [hostOption, setHostOption] = useState<ParkingOption | null>(null);
  const [lookupComplete, setLookupComplete] = useState(
    Boolean(staticOption || providedOption),
  );

  useEffect(() => {
    let active = true;
    if (staticOption || providedOption) {
      setHostOption(null);
      setLookupComplete(true);
      return () => {
        active = false;
      };
    }
    setLookupComplete(false);
    void Promise.all([loadDemoHostSpots(), loadApprovedHostCatalog()])
      .then(([spots, catalog]) => {
        if (!active) return;
        const spot = spots.find(
          ({ id, status, storage }) =>
            id === route.params.optionId &&
            status === "approved" &&
            storage !== "supabase",
        );
        setHostOption(
          spot
            ? toParkingOption(spot)
            : (catalog.find(({ id }) => id === route.params.optionId) ?? null),
        );
        setLookupComplete(true);
      })
      .catch(() => {
        if (active) setLookupComplete(true);
      });
    return () => {
      active = false;
    };
  }, [route.params.optionId, staticOption, providedOption]);

  const option = providedOption ?? staticOption ?? hostOption;
  const refreshRatings = () => {
    if (!option) return;
    void loadParkingRatingSummary(option.id).then((summary) => {
      if (!summary) return;
      setRatingSummary({
        average: summary.average ?? undefined,
        count: summary.count,
      });
    });
  };
  useEffect(() => {
    refreshRatings();
  }, [option?.id]);
  useEffect(() => {
    let active = true;
    const userId = session?.user.id;
    if (!userId) {
      setIsFavorite(false);
      return () => {
        active = false;
      };
    }
    void loadClientFavoriteIds(userId).then((ids) => {
      if (active) setIsFavorite(ids.includes(route.params.optionId));
    });
    return () => {
      active = false;
    };
  }, [route.params.optionId, session?.user.id]);
  if (!option) {
    return (
      <Screen scrollable contentStyle={styles.content}>
        <Surface style={styles.loadingCard}>
          <View style={styles.loadingIcon}>
            <AppIcon name="garage" size={26} color={colors.primary} />
          </View>
          <AppText variant="title">
            {lookupComplete ? "No encontramos esta opción" : "Cargando ficha…"}
          </AppText>
          <AppText color="muted">
            {lookupComplete
              ? "Volvé a los resultados y elegí otra alternativa."
              : "Estamos recuperando los datos de demostración."}
          </AppText>
          {lookupComplete ? (
            <Action
              label="Volver a los resultados"
              onPress={() => navigation.goBack()}
            />
          ) : null}
        </Surface>
      </Screen>
    );
  }

  const isOsmRecord = Boolean(option.osmElement);
  const dataSource = getDataSourcePresentation(option);
  const supply = getSupplyPresentation(option.kind);
  const availability =
    option.listingMode === "informational"
      ? "Solo informativa"
      : isOsmRecord
        ? "Sin confirmar"
        : (option.dataSource === "host" ||
              option.dataSource === "verified_catalog") &&
            option.listingMode === "reservable"
          ? option.availabilityReport?.fresh
            ? "Reporte del anfitrión · hasta 10 min"
            : option.availabilityReport
              ? "Último reporte vencido"
              : "Sin confirmar"
          : "No disponible";
  const price = getPriceSummary(option, isOsmRecord);
  const toggleFavorite = async () => {
    if (!session?.user.id) {
      navigation.navigate("CustomerAccess", { mode: "sign-in" });
      return;
    }
    const ids = await loadClientFavoriteIds(session.user.id);
    const next = ids.includes(option.id)
      ? ids.filter((id) => id !== option.id)
      : [...ids, option.id];
    await saveClientFavoriteIds(session.user.id, next);
    setIsFavorite(next.includes(option.id));
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Surface elevated style={[styles.hero, darkMode && styles.heroDark]}>
        <View style={styles.heroTopline}>
          <View style={[styles.heroIcon, darkMode && styles.heroIconDark]}>
            <AppIcon
              name={option.kind === "street_recommendation" ? "pin" : "garage"}
              size={29}
              color={darkMode ? darkColors.primaryText : colors.primary}
            />
          </View>
          <View style={styles.heroCopy}>
            <AppText color="primary" variant="caption" style={styles.eyebrow}>
              DETALLE DE LA OPCIÓN
            </AppText>
            <AppText
              color="default"
              variant="title"
              numberOfLines={2}
              style={styles.name}
            >
              {option.title}
            </AppText>
            <View style={styles.heroAddress}>
              <AppIcon
                name="pin"
                size={13}
                color={darkMode ? darkColors.textMuted : colors.textMuted}
              />
              <AppText color="muted" variant="caption" numberOfLines={2}>
                {option.address}
              </AppText>
            </View>
          </View>
        </View>
        <View style={styles.heroChips}>
          <ParkingRatingSummary
            average={ratingSummary.average ?? option.ratingSummary?.average}
            count={ratingSummary.count || option.ratingSummary?.count || 0}
            compact
          />
          <View style={[styles.heroChip, darkMode && styles.heroChipDark]}>
            <AppIcon
              name={option.kind === "street_recommendation" ? "pin" : "garage"}
              size={14}
              color={colors.primary}
            />
            <AppText
              color="primary"
              variant="caption"
              style={styles.heroChipText}
            >
              {supply.label}
            </AppText>
          </View>
          <View style={[styles.heroChip, darkMode && styles.heroChipDark]}>
            <AppIcon name="info" size={14} color={darkMode ? darkColors.textMuted : colors.textMuted} />
            <AppText color="muted" variant="caption" style={styles.heroChipText}>
              {dataSource.badgeLabel}
            </AppText>
          </View>
        </View>
      </Surface>

      <View style={styles.factGrid}>
        <FactCard
          icon="pin"
          label="Distancia"
          value={
            option.distanceSource === "walking_route"
              ? `${formatDistance(option.destinationDistanceMeters)} caminando`
              : `${formatDistance(option.destinationDistanceMeters)} aprox. en línea recta`
          }
          darkMode={darkMode}
        />
        <FactCard icon="info" label="Disponibilidad" value={availability} darkMode={darkMode} />
        <FactCard icon="payment-card" label="Precio" value={price} darkMode={darkMode} />
        <FactCard icon="garage" label="Modalidad" value={supply.label} darkMode={darkMode} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ir a ${option.title} desde tu ubicación`}
        onPress={() =>
          navigation.navigate("Home", {
            navigateToOptionId: option.id,
            startNavigation: true,
          })
        }
        style={({ pressed }) => [
          styles.goThereButton,
          darkMode && styles.goThereButtonDark,
          pressed && styles.goThereButtonPressed,
        ]}
      >
        <AppIcon name="locate" size={19} color={darkMode ? darkColors.background : "#FFFFFF"} />
        <AppText
          color="default"
          variant="label"
          style={[styles.goThereButtonText, darkMode && styles.goThereButtonTextDark]}
        >
          Ir
        </AppText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: detailsExpanded }}
        onPress={() => setDetailsExpanded((expanded) => !expanded)}
        style={[
          styles.moreDetailsButton,
          darkMode && styles.moreDetailsButtonDark,
        ]}
      >
        <AppIcon
          name="info"
          size={17}
          color={darkMode ? darkColors.primaryText : colors.primary}
        />
        <AppText color="default" variant="label" style={styles.moreDetailsText}>
          {detailsExpanded ? "Menos detalles" : "Más detalles"}
        </AppText>
        <AppIcon
          name={detailsExpanded ? "chevron-up" : "chevron-down"}
          size={18}
          color={darkMode ? darkColors.primaryText : colors.primary}
        />
      </Pressable>

      {detailsExpanded ? (
        <Entrance>
          {option.locationApproximate ? (
            <Surface style={styles.addressCard}>
              <View style={styles.addressCopy}>
                <AppText color="muted" variant="caption">
                  UBICACIÓN APROXIMADA
                </AppText>
                <AppText variant="label">
                  El punto marca la zona de referencia, no una entrada exacta.
                </AppText>
              </View>
            </Surface>
          ) : null}

          {option.availabilityReport ? (
            <Surface style={styles.addressCard}>
              <View style={styles.addressCopy}>
                <AppText color="muted" variant="caption">
                  ORIGEN Y VIGENCIA
                </AppText>
                <AppText variant="label">
                  {getAvailabilityReportNote(option.availabilityReport)}
                </AppText>
              </View>
            </Surface>
          ) : null}

      {option.dataSource !== "google_places" ? (
        <Surface
          style={[
            styles.sourceNotice,
            isOsmRecord ? styles.osmNotice : styles.demoNotice,
            darkMode &&
              (isOsmRecord ? styles.osmNoticeDark : styles.demoNoticeDark),
          ]}
        >
          <View style={styles.noticeHeading}>
            <View
              style={[
                styles.noticeIcon,
                isOsmRecord ? styles.osmNoticeIcon : styles.demoNoticeIcon,
              ]}
            >
              <AppIcon
                name="info"
                size={16}
                color={
                  isOsmRecord
                    ? darkMode
                      ? darkColors.mapDestination
                      : colors.mapDestination
                    : darkMode
                      ? darkColors.primaryText
                      : colors.primary
                }
              />
            </View>
            <View style={styles.noticeTitleCopy}>
              <AppText variant="label">{dataSource.detailTitle}</AppText>
              <AppText color="muted" variant="caption">
                {isOsmRecord ? "Datos de referencia · no verificados" : dataSource.badgeLabel}
              </AppText>
            </View>
          </View>
          <AppText color="muted" variant="caption" style={styles.noticeMessage}>
            {dataSource.detailMessage}
          </AppText>
          {isOsmRecord ? (
            <AppText color="muted" variant="caption" style={styles.attribution}>
              Datos comunitarios © OpenStreetMap contributors.
            </AppText>
          ) : null}
        </Surface>
      ) : null}

      <Action
        label={
          isFavorite ? "Guardado en tus favoritos" : "Guardar en favoritos"
        }
        variant={isFavorite ? "secondary" : "primary"}
        onPress={() => void toggleFavorite()}
      />
      <Action
        label="Reportar información incorrecta"
        variant="secondary"
        onPress={() =>
          navigation.navigate("ReportIssue", {
            sourceScreen: "ParkingOptionDetail",
            subjectId: option.id,
            subjectName: option.title,
            category: "place_information",
          })
        }
      />
      {option.hostDetails ? (
        <Surface style={styles.hostDetails}>
          <View style={styles.sectionHeading}>
            <View style={styles.sectionIcon}>
              <AppIcon name="garage" size={18} color={colors.primary} />
            </View>
            <AppText variant="title">Sobre este garage</AppText>
          </View>
          <View style={styles.hostGrid}>
            <MiniFact
              label="Capacidad"
              value={`${option.hostDetails.capacity} vehículos`}
            />
            <MiniFact
              label="Horario"
              value={option.hostDetails.schedule || "No informado"}
            />
            <MiniFact
              label="Cobertura"
              value={
                option.hostDetails.covered === "covered"
                  ? "Techado"
                  : "Descubierto"
              }
            />
            <MiniFact
              label="Tarifa declarada"
              value={`ARS ${option.hostDetails.hourlyRate}/h`}
            />
          </View>
          <InlineInfo
            label="Acceso"
            value={option.hostDetails.accessRules || "No informado"}
          />
          <InlineInfo
            label="Restricciones"
            value={option.hostDetails.restrictions || "No informadas"}
          />
          {option.hostDetails.maxVehicleLengthCm != null || option.hostDetails.maxVehicleWidthCm != null || option.hostDetails.maxVehicleHeightCm != null ? (
            <InlineInfo
              label="Límites declarados por el anfitrión"
              value={[
                option.hostDetails.maxVehicleLengthCm != null ? `largo ${option.hostDetails.maxVehicleLengthCm} cm` : null,
                option.hostDetails.maxVehicleWidthCm != null ? `ancho ${option.hostDetails.maxVehicleWidthCm} cm` : null,
                option.hostDetails.maxVehicleHeightCm != null ? `altura ${option.hostDetails.maxVehicleHeightCm} cm` : null,
              ].filter(Boolean).join(" · ")}
            />
          ) : null}
          {option.hostDetails.description ? (
            <View style={styles.descriptionBox}>
              <AppText color="muted" variant="caption">
                DESCRIPCIÓN
              </AppText>
              <AppText>{option.hostDetails.description}</AppText>
            </View>
          ) : null}
        </Surface>
      ) : null}

      {option.id === "demo-riomio-01" ? (
        <DemoQuoteSection
          optionId={option.id}
          optionTitle={option.title}
          navigation={navigation}
          onRatingUpdated={refreshRatings}
        />
      ) : null}

      {option.id === "osm-cartamarca" ? (
        <Surface style={styles.demoNotice}>
          <AppText variant="label">Tarifa de demostración</AppText>
          <AppText color="muted" variant="caption">
            La referencia de ARS 7.000 por hora iniciada o ARS 200.000 por 7
            días exactos es simulada y no fue confirmada por el operador. Esta
            opción es informativa: no se reserva ni se paga desde Izipark.
          </AppText>
        </Surface>
      ) : null}

        </Entrance>
      ) : null}
      <Action
        label="Volver a los resultados"
        icon={<AppIcon name="arrow-right" color={colors.onPrimary} />}
        onPress={() => navigation.goBack()}
      />
    </Screen>
  );
}

function FactCard({
  icon,
  label,
  value,
  darkMode,
}: {
  icon: "pin" | "info" | "payment-card" | "garage";
  label: string;
  value: string;
  darkMode: boolean;
}) {
  return (
    <Surface style={[styles.factCard, darkMode && styles.factCardDark]}>
      <View style={[styles.factIcon, darkMode && styles.factIconDark]}>
        <AppIcon name={icon} size={16} color={darkMode ? darkColors.primaryText : colors.primary} />
      </View>
      <View style={styles.factCopy}>
        <AppText color="muted" variant="caption" style={styles.factLabel}>
          {label}
        </AppText>
        <AppText variant="label" numberOfLines={2} style={styles.factValue}>
          {value}
        </AppText>
      </View>
    </Surface>
  );
}

function MiniFact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.miniFact}>
      <AppText color="muted" variant="caption">
        {label}
      </AppText>
      <AppText variant="label" numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

function InlineInfo({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.inlineInfo}>
      <AppText color="muted" variant="caption" style={styles.inlineLabel}>
        {label}
      </AppText>
      <AppText variant="caption" style={styles.inlineValue}>
        {value}
      </AppText>
    </View>
  );
}

function getPriceSummary(option: ParkingOption, isOsmRecord: boolean) {
  if (option.hostDetails && option.listingMode === "reservable") {
    const hourly = Number(option.hostDetails.hourlyRate);
    const weekly = Number(option.hostDetails.weeklyRate);
    const rates = [
      Number.isFinite(hourly) && hourly > 0 ? `${formatARS(hourly)}/h` : null,
      Number.isFinite(weekly) && weekly > 0 ? `${formatARS(weekly)}/sem` : null,
    ].filter((value): value is string => Boolean(value));
    return rates.length
      ? `${rates.join(" · ")} · tarifa declarada`
      : "Tarifa no informada";
  }
  if (option.id === "osm-cartamarca" || option.id === "demo-riomio-01")
    return "ARS 7.000/h · 200.000/7 días*";
  if (isOsmRecord) return "No informado";
  return option.listingMode === "informational"
    ? "No informado"
    : "Sin precio real";
}

function formatARS(amount: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDistance(distanceMeters: number): string {
  return distanceMeters < 1_000
    ? `${distanceMeters} m`
    : `${(distanceMeters / 1_000).toFixed(1)} km`;
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.xxxl },
  loadingCard: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  loadingIcon: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.primaryMuted,
  },
  hero: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.xxl,
    backgroundColor: colors.surface,
  },
  heroDark: {
    backgroundColor: darkColors.surface,
    borderColor: darkColors.resultCardBorder,
  },
  heroTopline: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroIcon: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: colors.primaryMuted,
  },
  heroIconDark: { backgroundColor: darkColors.primaryMuted },
  heroCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  eyebrow: { fontWeight: "800", letterSpacing: 1, color: colors.primary },
  name: { fontSize: 23, lineHeight: 28 },
  heroAddress: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: 2,
  },
  heroChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  heroChip: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  heroChipDark: { backgroundColor: darkColors.surface },
  heroChipText: { fontWeight: "700", fontSize: 11 },
  factGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  factCard: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  factCardDark: {
    backgroundColor: darkColors.surfaceMuted,
    borderColor: darkColors.resultCardBorder,
  },
  factIcon: {
    width: 28,
    height: 28,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  factIconDark: { backgroundColor: darkColors.surface },
  factCopy: { flex: 1, minWidth: 0, gap: 1 },
  factLabel: { fontSize: 10 },
  factValue: { flex: 1, fontSize: 12, lineHeight: 15 },
  addressCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  moreDetailsButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  moreDetailsButtonDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  moreDetailsText: { flex: 1 },
  addressCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  goThereButton: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
  },
  goThereButtonDark: { backgroundColor: darkColors.primaryText },
  goThereButtonPressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  goThereButtonText: { color: "#FFFFFF", fontWeight: "800" },
  goThereButtonTextDark: { color: darkColors.background },
  sourceNotice: { gap: spacing.md },
  reviewsList: { gap: spacing.sm },
  reviewItem: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  reviewItemDark: { backgroundColor: darkColors.surfaceMuted },
  reviewItemHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  osmNotice: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  demoNotice: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
  },
  osmNoticeDark: {
    backgroundColor: darkColors.surfaceMuted,
    borderColor: darkColors.border,
  },
  demoNoticeDark: {
    backgroundColor: darkColors.surfaceMuted,
    borderColor: darkColors.border,
  },
  noticeHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  noticeIcon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  osmNoticeIcon: { backgroundColor: colors.primaryMuted },
  demoNoticeIcon: { backgroundColor: colors.primaryMuted },
  noticeTitleCopy: { flex: 1, gap: 2 },
  noticeMessage: { lineHeight: 19 },
  attribution: { paddingTop: spacing.xs, fontSize: 10, lineHeight: 14 },
  hostDetails: { gap: spacing.md, backgroundColor: colors.surface },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: colors.primaryMuted,
  },
  hostGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  miniFact: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: "47%",
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.resultCard,
  },
  inlineInfo: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  inlineLabel: { width: 88, fontWeight: "700" },
  inlineValue: { flex: 1, lineHeight: 18 },
  descriptionBox: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
});
