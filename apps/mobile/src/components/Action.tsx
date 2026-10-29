import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import type { ReactNode } from "react";

import { colors, radii, spacing } from "../theme";
import { AppText } from "./AppText";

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

  return (
    <Pressable
      {...props}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ ...accessibilityState, disabled: isDisabled }}
      disabled={isDisabled}
      onBlur={handleBlur}
      onFocus={handleFocus}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : styles.secondary,
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        focused && styles.focused,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      <View style={styles.content}>
        {icon ? <View style={styles.icon}>{icon}</View> : null}
        <AppText
          color={isDisabled ? "disabled" : primary ? "onPrimary" : "primary"}
          variant="bodyStrong"
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderRadius: radii.lg,
  },
  primary: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  primaryPressed: {
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  secondary: {
    borderColor: colors.primary,
    backgroundColor: colors.secondarySurface,
    borderWidth: 2,
  },
  secondaryPressed: {
    borderColor: colors.primaryPressed,
    backgroundColor: colors.secondaryPressed,
  },
  focused: {
    borderColor: colors.focus,
  },
  disabled: {
    borderColor: colors.disabled,
    backgroundColor: colors.disabled,
    borderWidth: 2,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  icon: {
    alignItems: "center",
    justifyContent: "center",
  },
});
