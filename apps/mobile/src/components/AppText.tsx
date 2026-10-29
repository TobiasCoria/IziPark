import { StyleSheet, Text } from "react-native";
import type { TextProps } from "react-native";

import { colors, typography } from "../theme";
import type { TextVariant } from "../theme";

type TextColor =
  | "default"
  | "muted"
  | "primary"
  | "accent"
  | "onPrimary"
  | "onPrimaryMuted"
  | "disabled";

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: TextColor;
}

const textColors: Record<TextColor, string> = {
  default: colors.text,
  muted: colors.textMuted,
  primary: colors.primary,
  accent: colors.accent,
  onPrimary: colors.onPrimary,
  onPrimaryMuted: colors.onPrimaryMuted,
  disabled: colors.disabledText,
};

export function AppText({
  variant = "body",
  color = "default",
  style,
  ...props
}: AppTextProps) {
  return (
    <Text
      {...props}
      style={[
        styles.base,
        typography[variant],
        { color: textColors[color] },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    includeFontPadding: false,
  },
});
