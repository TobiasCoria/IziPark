import { StyleSheet, View } from "react-native";

import { AppText } from "../components";
import { colors, radii, spacing } from "../theme";

export interface ParkingRatingSummaryProps {
  average?: number;
  count: number;
  compact?: boolean;
}

/** Shows verified review aggregates; listings without reviews are clearly unrated. */
export function ParkingRatingSummary({
  average,
  count,
  compact = false,
}: ParkingRatingSummaryProps) {
  const hasReviews = count > 0 && Number.isFinite(average);
  const safeAverage = hasReviews ? Math.max(0, Math.min(5, average ?? 0)) : 0;
  const filledStars = Math.round(safeAverage);

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={
        hasReviews
          ? `Calificación promedio ${safeAverage.toFixed(1)} de 5, ${count} opiniones verificadas`
          : "Aún sin calificaciones verificadas"
      }
      style={[styles.container, compact && styles.compact]}
    >
      {hasReviews ? (
        <>
          <AppText color="accent" variant="label" style={styles.stars}>
            {"★".repeat(filledStars)}
            {"☆".repeat(5 - filledStars)}
          </AppText>
          <AppText variant="label" style={styles.average}>
            {safeAverage.toFixed(1)}
          </AppText>
          <AppText color="muted" variant="caption">
            ({count})
          </AppText>
        </>
      ) : (
        <>
          <AppText color="accent" variant="label" style={styles.stars}>
            ☆☆☆☆☆
          </AppText>
          <AppText color="muted" variant="caption">
            Nuevo · sin calificaciones
          </AppText>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.accentMuted,
  },
  compact: { minHeight: 26, paddingHorizontal: spacing.sm, gap: spacing.xs },
  stars: { letterSpacing: 1, fontSize: 14 },
  average: { fontVariant: ["tabular-nums"] },
});
