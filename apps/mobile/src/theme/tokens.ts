import { Platform } from "react-native";
import type { TextStyle, ViewStyle } from "react-native";

export const colors = {
  background: "#F7FAF8",
  backgroundBlock: "#EAF3EF",
  backgroundRoad: "#F1F6F3",
  backgroundLine: "#D9E5DE",
  surface: "#FFFFFF",
  resultCard: "#F8FBF9",
  resultCardBorder: "#DBE6DF",
  surfaceMuted: "#EDF4F0",
  text: "#14271E",
  textMuted: "#52685D",
  border: "#D5E2DA",
  primary: "#145A3C",
  primaryText: "#104B34",
  primaryPressed: "#0C432D",
  primaryMuted: "#E4F1E9",
  secondarySurface: "#EFF7F3",
  secondaryPressed: "#DCEFE5",
  accent: "#167FA8",
  accentStrong: "#258DB7",
  accentMuted: "#E4F4FA",
  infoMuted: "#EAF6FA",
  infoSurface: "#EAF6FA",
  infoBorder: "#C7E6F1",
  successSurface: "#E4F2E9",
  successBorder: "#B9D8C5",
  warningSurface: "#F7EEDC",
  warningBorder: "#E5D0A9",
  referenceSurface: "#E9EFF5",
  referenceBorder: "#C9D8E5",
  danger: "#913E36",
  dangerSurface: "#F8E9E6",
  dangerBorder: "#E3B9B3",
  mapDestination: "#168CC2",
  mapRoute: "#1596D2",
  mapRouteSecondary: "#5CA77C",
  onPrimary: "#FFFFFF",
  onPrimaryMuted: "#DCEDE4",
  focus: "#168CC2",
  disabled: "#D2E3D9",
  disabledText: "#52685D",
} as const;

export const darkColors = {
  ...colors,
  background: "#080817",
  backgroundBlock: "#0D1025",
  backgroundRoad: "#11162C",
  backgroundLine: "#272C49",
  surface: "#10142A",
  resultCard: "#151A33",
  resultCardBorder: "#303650",
  surfaceMuted: "#1B203A",
  text: "#E7EAF2",
  textMuted: "#B8BED0",
  border: "#3A405B",
  primary: "#3A61B3",
  primaryText: "#E5C56C",
  primaryPressed: "#284787",
  primaryMuted: "#202746",
  secondarySurface: "#14192F",
  secondaryPressed: "#252B48",
  accent: "#E5BB66",
  accentStrong: "#E5BB66",
  accentMuted: "#332B1D",
  infoMuted: "#1A2240",
  infoSurface: "#171D35",
  infoBorder: "#384264",
  successSurface: "#17271F",
  successBorder: "#31523D",
  warningSurface: "#332A1A",
  warningBorder: "#69552D",
  referenceSurface: "#1A2037",
  referenceBorder: "#424963",
  danger: "#FFADA1",
  dangerSurface: "#392522",
  dangerBorder: "#674039",
  mapDestination: "#5AAEFF",
  mapRoute: "#4FA3FF",
  mapRouteSecondary: "#B6C4D6",
  onPrimary: "#E7EAF2",
  onPrimaryMuted: "#B8BED0",
  focus: "#65B1FF",
  disabled: "#334154",
  disabledText: "#8D9BAD",
} as const;

export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  card: 18,
  screen: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  xxxxl: 64,
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 28,
  full: 999,
} as const;

export const typography = {
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "800",
    fontFamily: Platform.select({ android: "sans-serif" }),
    letterSpacing: -1,
  },
  title: {
    fontSize: 25,
    lineHeight: 31,
    fontWeight: "700",
    fontFamily: Platform.select({ android: "sans-serif-medium" }),
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600",
    fontFamily: Platform.select({ android: "sans-serif-medium" }),
    letterSpacing: -0.15,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "400",
  },
  bodyStrong: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "600",
    fontFamily: Platform.select({ android: "sans-serif-medium" }),
  },
  label: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    fontFamily: Platform.select({ android: "sans-serif-medium" }),
  },
  caption: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "400",
  },
  overline: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
} as const satisfies Record<string, TextStyle>;

const platformCardShadow = Platform.select<ViewStyle>({
  ios: {
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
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
