import { Pressable, StyleSheet, View } from "react-native";
import type { PressableProps } from "react-native";

import {
  AnimatedPressable,
  AppIcon,
  AppText,
  StatusBadge,
  Surface,
} from "../components";
import { colors, radii, spacing } from "../theme";
import type { ParkingSupplyKind } from "@izipark/contracts";
import type { ParkingOption } from "./fixtures";
import { getAvailabilityReportNote, getDataSourcePresentation } from "./search";
import { ParkingRatingSummary } from "./ParkingRatingSummary";
import { useAppExperience } from "../navigation/AppExperience";
import { darkColors } from "../theme/tokens";

interface ParkingResultCardProps {
  option: ParkingOption;
  rank: number;
  onPress?: PressableProps["onPress"];
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  ratingSummary?: { average?: number; count: number };
  compact?: boolean;
}

export function ParkingResultCard({
  option,
  rank,
  onPress,
  isFavorite = false,
  onToggleFavorite,
  ratingSummary,
  compact = false,
}: ParkingResultCardProps) {
  const { darkMode } = useAppExperience();
  const isOsmRecord = Boolean(option.osmElement);
  const category = getCardCategory(option.kind);
  const dataSource = getDataSourcePresentation(option);
  const sourceLabel = dataSource.badgeLabel;
  const note = option.availabilityReport
    ? getAvailabilityReportNote(option.availabilityReport)
    : isOsmRecord
      ? "Disponibilidad y precio sin confirmar"
      : option.dataSource === "google_places"
        ? "Google Maps · acceso y disponibilidad sin confirmar"
        : option.dataSource === "host"
          ? option.listingMode === "reservable"
            ? "Publicación demo · datos sin verificar"
            : "Ficha informativa · no reservable"
          : option.dataSource === "catalog"
            ? "Referencia · operación a confirmar"
            : option.dataSource === "verified_catalog"
              ? option.listingMode === "reservable"
                ? "Tarifa declarada · disponibilidad a confirmar"
                : "Publicación informativa · no reservable"
              : "Ejemplo ficticio · no reservable";
  const compactNote = option.availabilityReport
    ? option.availabilityReport.fresh
      ? "Reporte reciente · sin verificar"
      : "Reporte vencido"
    : isOsmRecord || option.dataSource === "google_places"
      ? "Disponibilidad sin confirmar"
      : option.dataSource === "host" || option.dataSource === "verified_catalog"
        ? option.listingMode === "reservable"
          ? "Plazas sin verificar"
          : "Informativa · no reservable"
        : option.dataSource === "catalog"
          ? "Referencia informativa"
          : "Ejemplo · no reservable";
  return (
    <AnimatedPressable
      accessibilityLabel={`${rank}. ${option.title}. ${formatOptionDistance(option)}${option.walkingDurationSeconds != null ? `, ${formatDuration(option.walkingDurationSeconds)} a pie` : ""}. ${category.label}. ${sourceLabel}. Ver información.`}
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => (pressed && onPress ? styles.pressed : undefined)}
    >
      <Surface elevated style={[styles.card, compact && styles.cardCompact]}>
        <View style={styles.header}>
          <View
            style={[
              styles.rankBadge,
              compact && styles.rankBadgeCompact,
              darkMode && styles.rankBadgeDark,
            ]}
          >
            <AppText
              color="onPrimary"
              variant="caption"
              style={[styles.rankText, compact && styles.rankTextCompact]}
            >
              {String(rank).padStart(2, "0")}
            </AppText>
          </View>
          <View style={styles.titleBlock}>
            <AppText
              variant="title"
              numberOfLines={compact ? 1 : 2}
              style={[styles.name, compact && styles.nameCompact]}
            >
              {option.title}
            </AppText>
            <AppText color="muted" variant="caption" numberOfLines={1}>
              {category.label}
            </AppText>
          </View>
          {onToggleFavorite ? (
            <Pressable
              accessibilityLabel={
                isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"
              }
              accessibilityRole="button"
              onPress={(event) => {
                event.stopPropagation();
                onToggleFavorite();
              }}
              style={styles.favoriteButton}
            >
              <AppIcon
                name="heart"
                size={18}
                color={darkMode ? darkColors.primary : colors.primary}
                filled={isFavorite}
              />
            </Pressable>
          ) : null}
        </View>

        <View
          style={[
            styles.addressRow,
            compact && styles.addressRowCompact,
            darkMode && styles.addressRowDark,
          ]}
        >
          <AppIcon
            name="pin"
            size={15}
            color={darkMode ? darkColors.primaryText : colors.primary}
          />
          <AppText
            numberOfLines={1}
            style={[styles.address, darkMode && styles.addressDark]}
          >
            {option.address}
          </AppText>
        </View>

        <View style={[styles.metaRow, compact && styles.metaRowCompact]}>
          <View style={styles.chipRow}>
            <StatusBadge
              label={sourceLabel}
              tone="neutral"
            />
          </View>
          <View style={[styles.factsRow, compact && styles.factsRowCompact]}>
            <View
              style={[
                styles.distancePill,
                compact && styles.distancePillCompact,
              ]}
            >
              <AppIcon
                name="pin"
                size={14}
                color={darkMode ? darkColors.primaryText : colors.primary}
              />
              <AppText
                color="primary"
                variant="caption"
                style={styles.distanceValue}
              >
                {formatOptionDistance(option)}
              </AppText>
            </View>
            {option.walkingDurationSeconds != null ? (
              <View
                style={[
                  styles.distancePill,
                  compact && styles.distancePillCompact,
                ]}
              >
                <AppIcon
                  name="walk"
                  size={14}
                  color={darkMode ? darkColors.primaryText : colors.primary}
                />
                <AppText
                  color="primary"
                  variant="caption"
                  style={styles.distanceValue}
                >
                  {formatDuration(option.walkingDurationSeconds)} a pie
                </AppText>
              </View>
            ) : null}
            <ParkingRatingSummary
              average={ratingSummary?.average ?? option.ratingSummary?.average}
              count={ratingSummary?.count ?? option.ratingSummary?.count ?? 0}
              compact
            />
          </View>
        </View>

        {onPress ? (
          <View style={[styles.footer, compact && styles.footerCompact]}>
            <AppText
              color="muted"
              variant="caption"
              numberOfLines={1}
              style={styles.guidance}
            >
              {compact ? compactNote : note}
            </AppText>
            <View style={styles.footerAction}>
              <AppText
                color="primary"
                variant="caption"
                style={styles.detailLabel}
              >
                {compact ? "Ficha" : "Detalle"}
              </AppText>
              <AppIcon
                name="arrow-right"
                size={17}
                color={darkMode ? darkColors.primary : colors.primary}
              />
            </View>
          </View>
        ) : null}
      </Surface>
    </AnimatedPressable>
  );
}

function getCardCategory(kind: ParkingSupplyKind): {
  label: string;
} {
  switch (kind) {
    case "private_space":
      return { label: "Cochera privada" };
    case "traditional_parking":
      return { label: "Estacionamiento" };
    case "street_recommendation":
      return { label: "Referencia en calle" };
  }
}

function formatDistance(distanceMeters: number): string {
  return distanceMeters < 1_000
    ? `${distanceMeters} m`
    : `${(distanceMeters / 1_000).toFixed(1)} km`;
}

function formatOptionDistance(option: ParkingOption): string {
  const distance = formatDistance(option.destinationDistanceMeters);
  return option.distanceSource === "walking_route"
    ? distance
    : `${distance} · línea recta`;
}

function formatDuration(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.xl,
  },
  cardCompact: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.lg,
  },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rankBadge: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  rankBadgeCompact: { width: 30, height: 30, borderRadius: radii.sm },
  rankBadgeDark: { backgroundColor: darkColors.primary },
  rankText: { fontWeight: "800", fontVariant: ["tabular-nums"] },
  rankTextCompact: { fontSize: 10 },
  titleBlock: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 17, lineHeight: 22 },
  nameCompact: { fontSize: 15, lineHeight: 19 },
  distanceValue: {
    fontSize: 13,
    lineHeight: 17,
    fontVariant: ["tabular-nums"],
  },
  favoriteButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  addressRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  addressRowCompact: {
    minHeight: 28,
    paddingHorizontal: spacing.xs,
    backgroundColor: "transparent",
  },
  address: { flex: 1, color: colors.text, fontSize: 13 },
  addressDark: { color: darkColors.text },
  addressRowDark: { backgroundColor: darkColors.surfaceMuted },
  metaRow: { gap: spacing.sm },
  metaRowCompact: { gap: spacing.xs },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  badgeText: { fontWeight: "700", fontSize: 10 },
  factsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  factsRowCompact: { justifyContent: "flex-start", gap: spacing.xs },
  distancePill: {
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  distancePillCompact: { minHeight: 26, paddingHorizontal: spacing.xs },
  guidance: { flex: 1, fontSize: 10, lineHeight: 13 },
  footer: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerCompact: { minHeight: 27, paddingTop: 2 },
  footerAction: {
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingLeft: spacing.sm,
    borderRadius: radii.full,
  },
  detailLabel: { fontWeight: "700" },
});
