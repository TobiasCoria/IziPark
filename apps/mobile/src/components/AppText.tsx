import { StyleSheet, Text } from "react-native";
import type { TextProps } from "react-native";

import { colors, typography } from "../theme";
import type { TextVariant } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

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

export function AppText({
  variant = "body",
  color = "default",
  style,
  ...props
}: AppTextProps) {
  const { darkMode } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
  const resolvedStyle = darkMode ? resolveDarkTextStyle(style) : style;
  const textColors: Record<TextColor, string> = {
    default: palette.text,
    muted: palette.textMuted,
    primary: palette.primaryText,
    accent: palette.accent,
    onPrimary: palette.onPrimary,
    onPrimaryMuted: palette.onPrimaryMuted,
    disabled: palette.disabledText,
  };
  return (
    <Text
      {...props}
      style={[
        styles.base,
        typography[variant],
        { color: textColors[color] },
        resolvedStyle,
      ]}
    />
  );
}

function resolveDarkTextStyle(style: AppTextProps["style"]) {
  const flattened = StyleSheet.flatten(style);
  if (!flattened?.color || typeof flattened.color !== "string") return style;
  const colorMap: Record<string, string> = {
    [colors.text]: darkColors.text,
    [colors.textMuted]: darkColors.textMuted,
    [colors.primary]: darkColors.primaryText,
    [colors.accent]: darkColors.accent,
    [colors.disabledText]: darkColors.disabledText,
    "#8E2D25": "#FF9B8D",
    "#A1352B": "#FF9B8D",
    "#9A3026": "#FFB4AA",
    "#795000": "#F3C96B",
    "#704500": "#F3C96B",
    "#842B24": "#FFB4AA",
    "#39483F": darkColors.textMuted,
    "#63736A": darkColors.textMuted,
    "#718078": darkColors.textMuted,
  };
  const mappedColor = colorMap[flattened.color];
  return mappedColor ? { ...flattened, color: mappedColor } : style;
}

const styles = StyleSheet.create({
  base: {
    includeFontPadding: false,
  },
});
