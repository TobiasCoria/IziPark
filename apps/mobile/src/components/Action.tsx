import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import type { ReactNode } from "react";

import { colors, elevation, radii, spacing } from "../theme";
import { AppText } from "./AppText";
import { AppIcon } from "./AppIcon";
import { AnimatedPressable } from "./AnimatedPressable";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export interface ActionProps extends Omit<
  PressableProps,
  "children" | "style"
> {
  label: string;
  icon?: ReactNode;
  variant?: "primary" | "secondary";
  style?: StyleProp<ViewStyle>;
}

type ActionFocusEvent = Parameters<NonNullable<PressableProps["onFocus"]>>[0];

export function Action({
  label,
  icon,
  variant = "primary",
  disabled = false,
  accessibilityLabel = label,
  accessibilityState,
  onBlur,
  onFocus,
  style,
  ...props
}: ActionProps) {
  const { darkMode } = useAppExperience();
  const [focused, setFocused] = useState(false);

  const handleFocus = (event: ActionFocusEvent) => {
    setFocused(true);
    onFocus?.(event);
  };

  const handleBlur = (event: ActionFocusEvent) => {
    setFocused(false);
    onBlur?.(event);
  };

  const primary = variant === "primary";
  const isDisabled = disabled ?? false;
  const hasBackIcon =
    !icon && label.trim().toLocaleLowerCase("es").startsWith("volver");

  return (
    <AnimatedPressable
      {...props}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ ...accessibilityState, disabled: isDisabled }}
      disabled={isDisabled}
      pressScale={0.975}
      android_ripple={{
        color: darkMode ? `${darkColors.primaryText}20` : `${colors.primary}18`,
        borderless: false,
      }}
      onBlur={handleBlur}
      onFocus={handleFocus}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : styles.secondary,
        primary && elevation.card,
        style,
        darkMode && (primary ? styles.primaryDark : styles.secondaryDark),
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        darkMode &&
          pressed &&
          (primary ? styles.primaryPressedDark : styles.secondaryPressedDark),
        focused && (darkMode ? styles.focusedDark : styles.focused),
        isDisabled && styles.disabled,
        darkMode && isDisabled && styles.disabledDark,
      ]}
    >
      <View style={styles.content}>
        {hasBackIcon ? (
          <View style={styles.icon}>
            <AppIcon
              name="arrow-left"
              size={19}
              color={darkMode ? darkColors.primaryText : colors.primary}
            />
          </View>
        ) : null}
        {icon ? <View style={styles.icon}>{icon}</View> : null}
        <AppText
          color={isDisabled ? "disabled" : primary ? "onPrimary" : "primary"}
          variant="bodyStrong"
        >
          {label}
        </AppText>
      </View>
      {primary ? (
        <View
          pointerEvents="none"
          style={[styles.hudEdge, darkMode && styles.hudEdgeDark]}
        />
      ) : null}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radii.md,
  },
  primary: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  primaryPressed: {
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  primaryDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primary,
  },
  primaryPressedDark: {
    borderColor: darkColors.primaryPressed,
    backgroundColor: darkColors.primaryPressed,
  },
  secondary: {
    borderColor: colors.border,
    backgroundColor: colors.secondarySurface,
    borderWidth: 1,
  },
  secondaryPressed: {
    borderColor: colors.border,
    backgroundColor: colors.secondaryPressed,
  },
  secondaryDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.secondarySurface,
  },
  secondaryPressedDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.secondaryPressed,
  },
  focused: {
    borderColor: colors.focus,
  },
  focusedDark: {
    borderColor: darkColors.focus,
  },
  disabled: {
    borderColor: colors.disabled,
    backgroundColor: colors.disabled,
    borderWidth: 2,
  },
  disabledDark: {
    borderColor: darkColors.disabled,
    backgroundColor: darkColors.disabled,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  hudEdge: {
    position: "absolute",
    left: spacing.md,
    width: 3,
    height: 18,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
    opacity: 0.9,
  },
  hudEdgeDark: { backgroundColor: darkColors.accent },
  icon: {
    alignItems: "center",
    justifyContent: "center",
  },
});
