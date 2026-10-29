import { Pressable, StyleSheet, View } from "react-native";
import type { PressableProps } from "react-native";

import { AnimatedPressable, AppIcon, AppText, Surface } from "../components";
import type { AppIconName } from "../components";
import { colors, radii, spacing } from "../theme";
import type { ParkingSupplyKind } from "@izipark/contracts";
import type { ParkingOption } from "./fixtures";
import { getDataSourcePresentation } from "./search";
import { ParkingRatingSummary } from "./ParkingRatingSummary";

interface ParkingResultCardProps {
  option: ParkingOption;
  rank: number;
  onPress?: PressableProps["onPress"];
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  ratingSummary?: { average?: number; count: number };
}

export function ParkingResultCard({
  option,
  rank,
  onPress,
  isFavorite = false,
  onToggleFavorite,
  ratingSummary,
}: ParkingResultCardProps) {
  const isOsmRecord = Boolean(option.osmElement);
  const category = getCardCategory(option.kind);
  const dataSource = getDataSourcePresentation(option);
  const sourceLabel = dataSource.badgeLabel;
  const note = isOsmRecord
    ? "Registro de mapa · disponibilidad sin confirmar"
    : option.dataSource === "host"
      ? option.listingMode === "reservable"
        ? "Publicación demo · ubicación y disponibilidad sin verificar"
        : "Publicación de anfitrión · informativa"
      : option.dataSource === "catalog"
        ? "Referencia informativa · datos a confirmar"
        : "Ejemplo ficticio · no representa un lugar real";

  return (
    <AnimatedPressable
      accessibilityLabel={`${rank}. ${option.title}. ${formatDistance(option.destinationDistanceMeters)} aproximados en línea recta. ${category.label}. ${sourceLabel}. Ver información.`}
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => (pressed && onPress ? styles.pressed : undefined)}
    >
      <Surface elevated style={styles.card}>
        <View style={styles.header}>
          <View
            style={[
              styles.placeIcon,
              isOsmRecord ? styles.osmIcon : styles.demoIcon,
            ]}
          >
            <AppIcon
              name={category.icon}
              size={24}
              color={isOsmRecord ? colors.mapDestination : colors.primary}
            />
          </View>
          <View style={styles.titleBlock}>
            <View style={styles.rankLine}>
              <AppText color="muted" variant="caption" style={styles.rank}>
                OPCIÓN {String(rank).padStart(2, "0")}
              </AppText>
              {option.dataSource === "host" &&
              option.listingMode === "reservable" ? (
                <View style={styles.approvedPill}>
                  <AppText
                    color="primary"
                    variant="caption"
                    style={styles.approvedText}
                  >
                    PUBLICADA
                  </AppText>
                </View>
              ) : null}
            </View>
            <AppText variant="title" numberOfLines={2} style={styles.name}>
              {option.title}
            </AppText>
          </View>
          <View style={styles.distancePanel}>
            <AppIcon name="pin" size={17} color={colors.primary} />
            <AppText
              color="primary"
              variant="title"
              style={styles.distanceValue}
            >
              {formatDistance(option.destinationDistanceMeters)}
            </AppText>
            <AppText
              color="muted"
              variant="caption"
              style={styles.distanceCaption}
            >
              aprox.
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
              <AppText
                color="primary"
                variant="title"
                style={styles.favoriteGlyph}
              >
                {isFavorite ? "♥" : "♡"}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.addressRow}>
          <AppIcon name="pin" size={16} color={colors.accentStrong} />
          <AppText numberOfLines={1} style={styles.address}>
            {option.address}
          </AppText>
        </View>

        <View style={styles.chipRow}>
          <View style={styles.categoryBadge}>
            <AppIcon name={category.icon} size={14} color={colors.primary} />
            <AppText color="primary" variant="caption" style={styles.badgeText}>
              {category.label}
            </AppText>
          </View>
          <View
            style={[
              styles.sourceBadge,
              isOsmRecord ? styles.osmBadge : styles.demoBadge,
            ]}
          >
            <View style={[styles.sourceDot, isOsmRecord && styles.osmDot]} />
            <AppText
              color={isOsmRecord ? "default" : "primary"}
              variant="caption"
              style={styles.badgeText}
            >
              {sourceLabel}
            </AppText>
          </View>
        </View>

        <ParkingRatingSummary
          average={ratingSummary?.average ?? option.ratingSummary?.average}
          count={ratingSummary?.count ?? option.ratingSummary?.count ?? 0}
          compact
        />

        <View
          style={[
            styles.sourceNote,
            isOsmRecord ? styles.osmNote : styles.demoNote,
          ]}
        >
          <AppIcon
            name="info"
            size={15}
            color={isOsmRecord ? colors.mapDestination : colors.primary}
          />
          <AppText
            color={isOsmRecord ? "default" : "primary"}
            variant="caption"
            numberOfLines={2}
            style={styles.guidance}
          >
            {note}
          </AppText>
        </View>

        {onPress ? (
          <View style={styles.footer}>
            <AppText color="primary" variant="label">
              Ver información del lugar
            </AppText>
            <View style={styles.footerArrow}>
              <AppIcon name="arrow-right" size={17} color={colors.onPrimary} />
            </View>
          </View>
        ) : null}
      </Surface>
    </AnimatedPressable>
  );
}

function getCardCategory(kind: ParkingSupplyKind): {
  icon: AppIconName;
  label: string;
} {
  switch (kind) {
    case "private_space":
      return { icon: "garage", label: "Cochera privada" };
    case "traditional_parking":
      return { icon: "garage", label: "Estacionamiento" };
    case "street_recommendation":
      return { icon: "pin", label: "Referencia en calle" };
  }
}

function formatDistance(distanceMeters: number): string {
  return distanceMeters < 1_000
    ? `${distanceMeters} m`
    : `${(distanceMeters / 1_000).toFixed(1)} km`;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderColor: colors.resultCardBorder,
    borderRadius: 22,
  },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  placeIcon: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  osmIcon: { backgroundColor: "#E2F0FA" },
  demoIcon: { backgroundColor: colors.primaryMuted },
  titleBlock: { flex: 1, minWidth: 0, gap: spacing.xs },
  rankLine: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  rank: { letterSpacing: 0.7, fontWeight: "800" },
  approvedPill: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  approvedText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  name: { fontSize: 18, lineHeight: 23 },
  distancePanel: {
    minWidth: 74,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryMuted,
  },
  distanceValue: {
    fontSize: 16,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
  },
  distanceCaption: { fontSize: 10, lineHeight: 13 },
  favoriteButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  favoriteGlyph: { fontSize: 23, lineHeight: 27 },
  addressRow: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "#F7F4EC",
  },
  address: { flex: 1, color: colors.text, fontSize: 13 },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  sourceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
  },
  osmBadge: { backgroundColor: "#E2F0FA" },
  demoBadge: { backgroundColor: colors.accentMuted },
  sourceDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  osmDot: { backgroundColor: colors.mapDestination },
  badgeText: { fontWeight: "700", fontSize: 11 },
  sourceNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  osmNote: { backgroundColor: "#EAF4FB" },
  demoNote: { backgroundColor: colors.accentMuted },
  guidance: { flex: 1, fontSize: 11, lineHeight: 15 },
  footer: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerArrow: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
});
