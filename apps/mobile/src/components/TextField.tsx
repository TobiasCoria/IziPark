import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";
import type { ReactNode } from "react";

import { colors, radii, spacing, typography } from "../theme";
import { AppText } from "./AppText";

export interface TextFieldProps extends Omit<
  TextInputProps,
  "editable" | "style"
> {
  label: string;
  hint?: string;
  leadingIcon?: ReactNode;
  disabled?: boolean;
}

type TextInputFocusEvent = Parameters<
  NonNullable<TextInputProps["onFocus"]>
>[0];

export function TextField({
  label,
  hint,
  leadingIcon,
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
      {leadingIcon ? (
        <View
          style={[
            styles.inputFrame,
            focused && styles.inputFrameFocused,
            disabled && styles.inputFrameDisabled,
          ]}
        >
          <View style={styles.leadingIcon}>{leadingIcon}</View>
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
              styles.inputWithIcon,
              disabled && styles.inputDisabled,
            ]}
          />
        </View>
      ) : (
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
      )}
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
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  inputFrame: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  inputFrameFocused: {
    borderWidth: 2,
    borderColor: colors.focus,
    paddingLeft: spacing.md - 1,
    paddingRight: spacing.sm - 1,
  },
  inputFrameDisabled: {
    backgroundColor: colors.disabled,
    borderColor: colors.disabledText,
  },
  leadingIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm,
    backgroundColor: colors.primaryMuted,
  },
  inputWithIcon: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: "transparent",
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
    borderColor: colors.disabledText,
  },
});
