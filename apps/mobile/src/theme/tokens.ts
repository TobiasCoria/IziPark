import { Platform } from "react-native";
import type { TextStyle, ViewStyle } from "react-native";

export const colors = {
  background: "#F4F7F5",
  surface: "#FFFFFF",
  surfaceMuted: "#EAF1ED",
  text: "#17211B",
  textMuted: "#526159",
  border: "#C8D4CD",
  primary: "#146C43",
  primaryPressed: "#0E5233",
  primaryMuted: "#DCEDE4",
  onPrimary: "#FFFFFF",
  focus: "#145DA0",
  disabled: "#E2E7E4",
  disabledText: "#737D77",
} as const;

export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
} as const;

export const typography = {
  display: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400",
  },
  bodyStrong: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "600",
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "400",
  },
} as const satisfies Record<string, TextStyle>;

const platformCardShadow = Platform.select<ViewStyle>({
  ios: {
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  android: {
    elevation: 3,
  },
  default: {},
});

export const elevation: Readonly<Record<"none" | "card", ViewStyle>> = {
  none: {},
  card: platformCardShadow ?? {},
};

export interface Theme {
  colors: typeof colors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  elevation: typeof elevation;
}

export const theme: Theme = {
  colors,
  spacing,
  radii,
  typography,
  elevation,
};

export type TextVariant = keyof typeof typography;
