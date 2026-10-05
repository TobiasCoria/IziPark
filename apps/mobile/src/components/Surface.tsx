import { StyleSheet, View } from "react-native";
import type { ViewProps } from "react-native";

import { colors, elevation, radii, spacing } from "../theme";

export interface SurfaceProps extends ViewProps {
  elevated?: boolean;
}

export function Surface({ elevated = false, style, ...props }: SurfaceProps) {
  return (
    <View
      {...props}
      style={[styles.base, elevated ? elevation.card : elevation.none, style]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
});
