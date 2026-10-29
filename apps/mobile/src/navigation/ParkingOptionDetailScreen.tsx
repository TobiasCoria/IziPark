import { useEffect, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { Action, AppIcon, AppText, Screen, Surface } from "../components";
import { parkingOptions } from "../home/fixtures";
import type { ParkingOption } from "../home/fixtures";
import { ParkingRatingSummary } from "../home/ParkingRatingSummary";
import type { ParkingReviewItem } from "@izipark/contracts";
import {
  getDataSourcePresentation,
  getSupplyPresentation,
} from "../home/search";
import { colors, radii, spacing } from "../theme";
import { DemoQuoteSection } from "./DemoQuoteSection";
import { useAuth } from "../auth/AuthProvider";
import { loadClientFavoriteIds, saveClientFavoriteIds } from "./clientFeedback";
import { loadParkingRatingSummary } from "./parkingRatings";
import { loadDemoHostSpots } from "./demoHostSpots";
import { toParkingOption } from "./hostSpotCatalog";
import type { RootStackScreenProps } from "./types";

export function ParkingOptionDetailScreen({
  navigation,
  route,
}: RootStackScreenProps<"ParkingOptionDetail">) {
  const staticOption = parkingOptions.find(
    ({ id }) => id === route.params.optionId,
  );
  const { session } = useAuth();
  const [isFavorite, setIsFavorite] = useState(false);
  const [ratingSummary, setRatingSummary] = useState<{
    average?: number;
    count: number;
  }>({ count: 0 });
  const [ratingReviews, setRatingReviews] = useState<ParkingReviewItem[]>([]);
  const [hostOption, setHostOption] = useState<ParkingOption | null>(null);
  const [lookupComplete, setLookupComplete] = useState(Boolean(staticOption));

  useEffect(() => {
    let active = true;
    if (staticOption) {
      setHostOption(null);
      setLookupComplete(true);
      return;
    }
    setLookupComplete(false);
    void loadDemoHostSpots()
      .then((spots) => {
        if (!active) return;
        const spot = spots.find(
          ({ id, status }) =>
            id === route.params.optionId && status === "approved",
        );
        setHostOption(spot ? toParkingOption(spot) : null);
        setLookupComplete(true);
      })
      .catch(() => {
        if (active) setLookupComplete(true);
      });
    return () => {
      active = false;
    };
  }, [route.params.optionId, staticOption]);

  const option = staticOption ?? hostOption;
  const refreshRatings = () => {
    if (!option) return;
    void loadParkingRatingSummary(option.id).then((summary) => {
      if (!summary) return;
      setRatingSummary({
        average: summary.average ?? undefined,
        count: summary.count,
      });
      setRatingReviews(summary.reviews);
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
        : option.dataSource === "host" && option.listingMode === "reservable"
          ? "No verificada"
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
      <Surface elevated style={styles.hero}>
        <View style={styles.heroTopline}>
          <View style={styles.heroIcon}>
            <AppIcon
              name={option.kind === "street_recommendation" ? "pin" : "garage"}
              size={29}
              color={colors.primary}
            />
          </View>
          <View style={styles.heroCopy}>
            <AppText
              color="onPrimaryMuted"
              variant="caption"
              style={styles.eyebrow}
            >
              DETALLE DE LA OPCIÓN
            </AppText>
            <AppText
              color="onPrimary"
              variant="title"
              numberOfLines={2}
              style={styles.name}
            >
              {option.title}
            </AppText>
          </View>
        </View>
        <View style={styles.heroChips}>
          <View style={styles.heroChip}>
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
          <View
            style={[
              styles.heroChip,
              isOsmRecord ? styles.osmChip : styles.demoChip,
            ]}
          >
            <View style={[styles.sourceDot, isOsmRecord && styles.osmDot]} />
            <AppText
              color={isOsmRecord ? "default" : "primary"}
              variant="caption"
              style={styles.heroChipText}
            >
              {dataSource.badgeLabel}
            </AppText>
          </View>
        </View>
      </Surface>

      <View style={styles.factGrid}>
        <FactCard
          icon="pin"
          label="Distancia"
          value={`${formatDistance(option.destinationDistanceMeters)} aprox.`}
          tone="green"
        />
        <FactCard
          icon="info"
          label="Disponibilidad"
          value={availability}
          tone={isOsmRecord ? "blue" : "amber"}
        />
        <FactCard
          icon="payment-card"
          label="Precio"
          value={price}
          tone="amber"
        />
        <FactCard
          icon="garage"
          label="Modalidad"
          value={supply.label}
          tone="green"
        />
      </View>

      <Surface style={styles.addressCard}>
        <View style={styles.addressIcon}>
          <AppIcon name="pin" size={22} color={colors.onPrimary} />
        </View>
        <View style={styles.addressCopy}>
          <AppText color="muted" variant="caption">
            DIRECCIÓN O REFERENCIA
          </AppText>
          <AppText variant="label">{option.address}</AppText>
          {option.locationApproximate ? (
            <AppText color="muted" variant="caption">
              Punto aproximado de zona; no es la ubicación exacta.
            </AppText>
          ) : null}
        </View>
      </Surface>

      <Surface
        style={[
          styles.sourceNotice,
          isOsmRecord ? styles.osmNotice : styles.demoNotice,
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
              color={isOsmRecord ? colors.mapDestination : colors.primary}
            />
          </View>
          <View style={styles.noticeTitleCopy}>
            <AppText variant="label">{dataSource.detailTitle}</AppText>
            <AppText color="muted" variant="caption">
              {isOsmRecord ? "Fuente: OpenStreetMap" : dataSource.badgeLabel}
            </AppText>
          </View>
        </View>
        <AppText color="muted" variant="caption" style={styles.noticeMessage}>
          {dataSource.detailMessage}
        </AppText>
      </Surface>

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
      <Surface style={styles.sourceNotice}>
        <View style={styles.noticeHeading}>
          <View style={styles.noticeIcon}>
            <AppIcon name="info" size={16} color={colors.primary} />
          </View>
          <View style={styles.noticeTitleCopy}>
            <AppText variant="label">Opiniones de clientes</AppText>
            <ParkingRatingSummary
              average={ratingSummary.average ?? option.ratingSummary?.average}
              count={ratingSummary.count || option.ratingSummary?.count || 0}
              compact
            />
          </View>
        </View>
        <AppText color="muted" variant="caption" style={styles.noticeMessage}>
          La opinión se habilitará al completar una estadía. El promedio y los
          comentarios solo contarán experiencias verificadas.
        </AppText>
        {ratingReviews.length ? (
          <View style={styles.reviewsList}>
            {ratingReviews.slice(0, 3).map((review) => (
              <View key={review.reviewId} style={styles.reviewItem}>
                <View style={styles.reviewItemHeading}>
                  <ParkingRatingSummary
                    average={review.stars}
                    count={1}
                    compact
                  />
                  <AppText color="primary" variant="caption">
                    ESTADÍA VERIFICADA
                  </AppText>
                </View>
                {review.comment ? <AppText>{review.comment}</AppText> : null}
              </View>
            ))}
          </View>
        ) : null}
      </Surface>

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

      {option.osmElement ? (
        <Action
          label="Ver registro en OpenStreetMap"
          onPress={() =>
            void Linking.openURL(
              `https://www.openstreetmap.org/${option.osmElement?.type}/${option.osmElement?.id}`,
            )
          }
          variant="secondary"
        />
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
  tone,
}: {
  icon: "pin" | "info" | "payment-card" | "garage";
  label: string;
  value: string;
  tone: "green" | "blue" | "amber";
}) {
  const iconColor =
    tone === "blue"
      ? colors.mapDestination
      : tone === "amber"
        ? colors.accent
        : colors.primary;
  return (
    <Surface
      style={[
        styles.factCard,
        tone === "green"
          ? styles.factGreen
          : tone === "blue"
            ? styles.factBlue
            : styles.factAmber,
      ]}
    >
      <View style={styles.factIcon}>
        <AppIcon name={icon} size={17} color={iconColor} />
      </View>
      <AppText color="muted" variant="caption" style={styles.factLabel}>
        {label}
      </AppText>
      <AppText variant="label" numberOfLines={2} style={styles.factValue}>
        {value}
      </AppText>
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
  if (option.hostDetails && option.listingMode === "reservable")
    return `ARS ${option.hostDetails.hourlyRate}/h · ${option.hostDetails.weeklyRate}/sem`;
  if (option.id === "osm-cartamarca" || option.id === "demo-riomio-01")
    return "ARS 7.000/h · 200.000/7 días*";
  if (isOsmRecord) return "No informado";
  return option.listingMode === "informational"
    ? "No informado"
    : "Sin precio real";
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
    gap: spacing.md,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 26,
    backgroundColor: colors.primaryPressed,
  },
  heroTopline: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroIcon: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  heroCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  eyebrow: { fontWeight: "800", letterSpacing: 1 },
  name: { fontSize: 23, lineHeight: 28 },
  heroChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  heroChip: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  heroChipText: { fontWeight: "700", fontSize: 11 },
  osmChip: { backgroundColor: "#E2F0FA" },
  demoChip: { backgroundColor: colors.accentMuted },
  sourceDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  osmDot: { backgroundColor: colors.mapDestination },
  factGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  factCard: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: "47%",
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.lg,
  },
  factGreen: { backgroundColor: colors.primaryMuted, borderColor: "#B8D7C4" },
  factBlue: { backgroundColor: "#E2F0FA", borderColor: "#B6D5EA" },
  factAmber: { backgroundColor: colors.accentMuted, borderColor: "#F0D4A8" },
  factIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  factLabel: { fontSize: 11 },
  factValue: { minHeight: 38, fontSize: 14, lineHeight: 18 },
  addressCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  addressIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  addressCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  sourceNotice: { gap: spacing.md },
  reviewsList: { gap: spacing.sm },
  reviewItem: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  reviewItemHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  osmNotice: { backgroundColor: "#EAF4FB", borderColor: "#B6D5EA" },
  demoNotice: { backgroundColor: colors.accentMuted, borderColor: "#F0D4A8" },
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
  osmNoticeIcon: { backgroundColor: colors.surface },
  demoNoticeIcon: { backgroundColor: colors.surface },
  noticeTitleCopy: { flex: 1, gap: 2 },
  noticeMessage: { lineHeight: 19 },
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
