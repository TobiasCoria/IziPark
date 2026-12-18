import { StyleSheet, View } from "react-native";

import { AppIcon, AppText } from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export interface ParkingRatingSummaryProps {
  average?: number;
  count: number;
  compact?: boolean;
}

/** Renders only review aggregates backed by verified ratings. */
export function ParkingRatingSummary({
  average,
  count,
  compact = false,
}: ParkingRatingSummaryProps) {
  const { darkMode } = useAppExperience();
  const hasReviews = count > 0 && Number.isFinite(average);
  if (!hasReviews) return null;
  const safeAverage = Math.max(0, Math.min(5, average ?? 0));
  const filledStars = Math.round(safeAverage);

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`Calificación promedio ${safeAverage.toFixed(1)} de 5, ${count} opiniones verificadas`}
      style={[
        styles.container,
        darkMode && styles.containerDark,
        compact && styles.compact,
      ]}
    >
      <View style={styles.starRow}>
        {Array.from({ length: 5 }, (_, index) => {
          const filled = index < filledStars;
          return (
            <AppIcon
              key={index}
              name="star"
              size={compact ? 12 : 14}
              color={darkMode ? darkColors.accent : colors.accentStrong}
              filled={filled}
            />
          );
        })}
      </View>
      <AppText variant="label" style={styles.average}>
        {safeAverage.toFixed(1)}
      </AppText>
      <AppText color="muted" variant="caption">
        ({count})
      </AppText>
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
  containerDark: { backgroundColor: darkColors.accentMuted },
  compact: { minHeight: 26, paddingHorizontal: spacing.sm, gap: spacing.xs },
  starRow: { flexDirection: "row", alignItems: "center", gap: 1 },
  average: { fontVariant: ["tabular-nums"] },
});
