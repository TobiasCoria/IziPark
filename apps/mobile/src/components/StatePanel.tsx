import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { AppIcon } from "./AppIcon";
import type { AppIconName } from "./AppIcon";
import { AppText } from "./AppText";
import { colors, elevation, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export type StatePanelKind = "loading" | "empty" | "error" | "unconfirmed";

interface StatePanelProps {
  kind: StatePanelKind;
  title: string;
  description?: string;
  action?: ReactNode;
}

const icons: Record<Exclude<StatePanelKind, "loading">, AppIconName> = {
  empty: "list",
  error: "info",
  unconfirmed: "pin",
};

export function StatePanel({
  kind,
  title,
  description,
  action,
}: StatePanelProps) {
  const { darkMode } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
  const appearance = getAppearance(kind, palette);
  const hasAction = Boolean(action);

  return (
    <View
      accessibilityLiveRegion={kind === "loading" ? "polite" : undefined}
      accessibilityRole={kind === "error" ? "alert" : undefined}
      style={[
        styles.panel,
        hasAction && styles.panelWithAction,
        { backgroundColor: appearance.surface, borderColor: appearance.border },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: appearance.iconSurface }]}>
        {kind === "loading" ? (
          <ActivityIndicator color={appearance.icon} size="small" />
        ) : (
          <AppIcon name={icons[kind]} size={19} color={appearance.icon} />
        )}
      </View>
      <View style={[styles.copy, hasAction && styles.copyWithAction]}>
        <AppText variant="label" style={hasAction ? styles.centered : undefined}>
          {title}
        </AppText>
        {description ? (
          <AppText color="muted" variant="caption" style={hasAction ? styles.centered : undefined}>
            {description}
          </AppText>
        ) : null}
      </View>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

function getAppearance(
  kind: StatePanelKind,
  palette: typeof colors | typeof darkColors,
) {
  switch (kind) {
    case "loading":
      return {
        surface: palette.surface,
        border: palette.border,
        iconSurface: palette.primaryMuted,
        icon: palette.primaryText,
      };
    case "empty":
      return {
        surface: palette.surfaceMuted,
        border: palette.border,
        iconSurface: palette.primaryMuted,
        icon: palette.primaryText,
      };
    case "error":
      return {
        surface: palette.dangerSurface,
        border: palette.dangerBorder,
        iconSurface: palette.dangerSurface,
        icon: palette.danger,
      };
    case "unconfirmed":
      return {
        surface: palette.warningSurface,
        border: palette.warningBorder,
        iconSurface: palette.warningSurface,
        icon: palette.accent,
      };
  }
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderRadius: radii.xl,
    ...elevation.card,
  },
  panelWithAction: { flexDirection: "column", alignItems: "stretch" },
  icon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  copyWithAction: { alignItems: "center" },
  action: { width: "100%" },
  centered: { textAlign: "center" },
});
