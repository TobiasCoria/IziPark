import { StyleSheet, View } from "react-native";

import { AppText, Surface } from "../components";
import { colors, radii, spacing } from "../theme";
import type { ParkingOption } from "./fixtures";
import { getSupplyPresentation } from "./search";

interface ParkingResultCardProps {
  option: ParkingOption;
  rank: number;
}

export function ParkingResultCard({ option, rank }: ParkingResultCardProps) {
  const presentation = getSupplyPresentation(option.kind);

  return (
    <Surface
      accessibilityLabel={`Result ${rank}: ${option.title}. ${presentation.label}`}
      elevated
    >
      <View style={styles.heading}>
        <AppText variant="title" style={styles.name}>
          {rank}. {option.title}
        </AppText>
        <AppText color="muted" variant="label">
          {formatDistance(option.destinationDistanceMeters)}
        </AppText>
      </View>

      <View style={styles.supplyBadge}>
        <AppText color="primary" variant="label">
          {presentation.label}
        </AppText>
      </View>

      <AppText>{option.address}</AppText>
      <AppText color="muted">{option.note}</AppText>
      <AppText color="muted" variant="caption">
        {presentation.guidance}
      </AppText>
    </Surface>
  );
}

function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1_000) {
    return `${distanceMeters} m away`;
  }

  return `${(distanceMeters / 1_000).toFixed(1)} km away`;
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  name: {
    flex: 1,
  },
  supplyBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
});
