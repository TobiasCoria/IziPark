import { StyleSheet, View } from "react-native";

import { AppText } from "./AppText";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export type StatusTone =
  | "published"
  | "pending"
  | "changes"
  | "unconfirmed"
  | "reference"
  | "neutral";

interface StatusBadgeProps {
  label: string;
  tone: StatusTone;
}

export function StatusBadge({ label, tone }: StatusBadgeProps) {
  const { darkMode } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
  const appearance = getAppearance(tone, palette);

  return (
    <View
      accessibilityRole="text"
      style={[
        styles.badge,
        { backgroundColor: appearance.surface, borderColor: appearance.border },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: appearance.text }]} />
      <AppText
        color="default"
        variant="caption"
        numberOfLines={1}
        style={[styles.label, { color: appearance.text }]}
      >
        {label}
      </AppText>
    </View>
  );
}

function getAppearance(
  tone: StatusTone,
  palette: typeof colors | typeof darkColors,
) {
  switch (tone) {
    case "published":
      return {
        surface: palette.successSurface,
        border: palette.successBorder,
        text: palette.primaryText,
      };
    case "pending":
      return {
        surface: palette.warningSurface,
        border: palette.warningBorder,
        text: palette.accent,
      };
    case "changes":
      return {
        surface: palette.dangerSurface,
        border: palette.dangerBorder,
        text: palette.danger,
      };
    case "unconfirmed":
      return {
        surface: palette.warningSurface,
        border: palette.warningBorder,
        text: palette.accent,
      };
    case "reference":
      return {
        surface: palette.referenceSurface,
        border: palette.referenceBorder,
        text: palette.mapDestination,
      };
    case "neutral":
      return {
        surface: palette.surfaceMuted,
        border: palette.border,
        text: palette.textMuted,
      };
  }
}

const styles = StyleSheet.create({
  badge: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.full,
  },
  dot: { width: 7, height: 7, borderRadius: radii.full },
  label: { fontSize: 12, lineHeight: 16, fontWeight: "700" },
});
