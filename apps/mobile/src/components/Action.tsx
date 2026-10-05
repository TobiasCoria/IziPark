import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import type { PressableProps, StyleProp, ViewStyle } from "react-native";

import { colors, radii, spacing } from "../theme";
import { AppText } from "./AppText";

export interface ActionProps extends Omit<
  PressableProps,
  "children" | "style"
> {
  label: string;
  variant?: "primary" | "secondary";
  style?: StyleProp<ViewStyle>;
}

type ActionFocusEvent = Parameters<NonNullable<PressableProps["onFocus"]>>[0];

export function Action({
  label,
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
      <AppText
        color={isDisabled ? "muted" : primary ? "onPrimary" : "primary"}
        variant="bodyStrong"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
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
  secondary: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  secondaryPressed: {
    backgroundColor: colors.primaryMuted,
  },
  focused: {
    borderColor: colors.focus,
  },
  disabled: {
    borderColor: colors.disabled,
    backgroundColor: colors.disabled,
  },
});
