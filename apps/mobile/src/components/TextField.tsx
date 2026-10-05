import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";

import { colors, radii, spacing, typography } from "../theme";
import { AppText } from "./AppText";

export interface TextFieldProps extends Omit<
  TextInputProps,
  "editable" | "style"
> {
  label: string;
  hint?: string;
  disabled?: boolean;
}

type TextInputFocusEvent = Parameters<
  NonNullable<TextInputProps["onFocus"]>
>[0];

export function TextField({
  label,
  hint,
  disabled = false,
  accessibilityLabel = label,
  accessibilityHint = hint,
  accessibilityState,
  onBlur,
  onFocus,
  ...props
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);

  const handleFocus = (event: TextInputFocusEvent) => {
    setFocused(true);
    onFocus?.(event);
  };

  const handleBlur = (event: TextInputFocusEvent) => {
    setFocused(false);
    onBlur?.(event);
  };

  return (
    <View style={styles.group}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        {...props}
        accessibilityHint={accessibilityHint}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ ...accessibilityState, disabled }}
        editable={!disabled}
        onBlur={handleBlur}
        onFocus={handleFocus}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        style={[
          styles.input,
          focused && styles.inputFocused,
          disabled && styles.inputDisabled,
        ]}
      />
      {hint ? (
        <AppText color="muted" variant="caption">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.sm,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  inputFocused: {
    borderWidth: 2,
    borderColor: colors.focus,
    paddingHorizontal: spacing.lg - 1,
    paddingVertical: spacing.md - 1,
  },
  inputDisabled: {
    backgroundColor: colors.disabled,
    color: colors.disabledText,
  },
});
