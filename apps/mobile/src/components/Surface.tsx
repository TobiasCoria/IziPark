import { StyleSheet, View } from "react-native";
import type { ColorValue, ViewProps } from "react-native";

import { colors, elevation, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export interface SurfaceProps extends ViewProps {
  elevated?: boolean;
}

export function Surface({
  elevated = false,
  children,
  style,
  ...props
}: SurfaceProps) {
  const { darkMode } = useAppExperience();
  const flattenedStyle = StyleSheet.flatten(style) ?? {};
  const darkSurfaceStyle = darkMode
    ? {
        backgroundColor: mapLightSurface(flattenedStyle.backgroundColor),
        borderColor: mapLightBorder(flattenedStyle.borderColor),
      }
    : undefined;
  return (
    <View
      {...props}
      style={[
        styles.base,
        elevated ? elevation.card : elevation.none,
        style,
        darkSurfaceStyle,
      ]}
    >
      {children}
      {elevated ? (
        <View pointerEvents="none" style={styles.hudRail}>
          <View
            style={[
              styles.hudRailActive,
              darkMode && styles.hudRailActiveDark,
            ]}
          />
          <View
            style={[
              styles.hudRailSegment,
              darkMode && styles.hudRailSegmentDark,
            ]}
          />
          <View
            style={[
              styles.hudRailSegment,
              darkMode && styles.hudRailSegmentDark,
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

function mapLightSurface(value: ColorValue | undefined): ColorValue {
  if (!value) return darkColors.surface;
  if (typeof value !== "string") return value;
  const mapping: Record<string, string> = {
    [colors.surface]: darkColors.surface,
    [colors.resultCard]: darkColors.resultCard,
    [colors.surfaceMuted]: darkColors.surfaceMuted,
    [colors.secondarySurface]: darkColors.secondarySurface,
    [colors.primaryMuted]: darkColors.primaryMuted,
    [colors.accentMuted]: darkColors.accentMuted,
    [colors.referenceSurface]: darkColors.referenceSurface,
    [colors.dangerSurface]: darkColors.dangerSurface,
    [colors.disabled]: darkColors.disabled,
    [colors.background]: darkColors.background,
    [colors.backgroundBlock]: darkColors.backgroundBlock,
    [colors.backgroundRoad]: darkColors.backgroundRoad,
    [colors.backgroundLine]: darkColors.backgroundLine,
    "#E2F0FA": "#203449",
    "#EAF4FB": "#1D3040",
    "#F7F4EC": darkColors.surfaceMuted,
    "#FFF7E8": "#30281D",
    "#FFF0C6": "#3D3020",
    "#FCE5E1": "#402522",
    "#FCEDEA": darkColors.dangerSurface,
    "#EAF3FB": "#1D3040",
    "#C2DCCE": darkColors.primaryMuted,
  };
  return mapping[value] ?? value;
}

function mapLightBorder(value: ColorValue | undefined): ColorValue {
  if (!value) return darkColors.border;
  if (typeof value !== "string") return value;
  if (value === colors.resultCardBorder) return darkColors.resultCardBorder;
  if (
    value === colors.border ||
    value === colors.infoBorder ||
    value === colors.successBorder ||
    value === colors.warningBorder ||
    value === colors.referenceBorder ||
    value === colors.dangerBorder
  ) {
    return darkColors.border;
  }
  return value;
}

const styles = StyleSheet.create({
  base: {
    position: "relative",
    gap: spacing.md,
    padding: spacing.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
  },
  hudRail: {
    position: "absolute",
    top: 7,
    right: spacing.lg,
    flexDirection: "row",
    gap: 3,
  },
  hudRailActive: {
    width: 24,
    height: 2,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
  },
  hudRailActiveDark: { backgroundColor: darkColors.accent },
  hudRailSegment: {
    width: 6,
    height: 2,
    borderRadius: radii.full,
    backgroundColor: colors.border,
  },
  hudRailSegmentDark: { backgroundColor: darkColors.border },
});
