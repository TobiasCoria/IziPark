import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";
import type { ReactNode } from "react";

import { colors, radii, spacing, typography } from "../theme";
import { AppText } from "./AppText";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export interface TextFieldProps extends Omit<
  TextInputProps,
  "editable" | "style"
> {
  label: string;
  hint?: string;
  leadingIcon?: ReactNode;
  trailingAction?: ReactNode;
  disabled?: boolean;
  onLeadingIconPress?: () => void;
}

type TextInputFocusEvent = Parameters<
  NonNullable<TextInputProps["onFocus"]>
>[0];

export function TextField({
  label,
  hint,
  leadingIcon,
  trailingAction,
  disabled = false,
  onLeadingIconPress,
  accessibilityLabel = label,
  accessibilityHint = hint,
  accessibilityState,
  onBlur,
  onFocus,
  ...props
}: TextFieldProps) {
  const { darkMode } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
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
      <AppText color="primary" variant="overline" style={styles.label}>
        {label}
      </AppText>
      {leadingIcon ? (
        <View
          style={[
            styles.inputFrame,
            darkMode && styles.inputFrameDark,
            focused && styles.inputFrameFocused,
            focused && darkMode && styles.inputFrameFocusedDark,
            disabled && styles.inputFrameDisabled,
            disabled && darkMode && styles.inputFrameDisabledDark,
          ]}
        >
          {onLeadingIconPress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buscar"
              hitSlop={6}
              onPress={onLeadingIconPress}
              style={[
                styles.leadingIcon,
                darkMode && styles.leadingIconDark,
                styles.leadingIconAction,
                darkMode && styles.leadingIconActionDark,
              ]}
              disabled={disabled}
            >
              {leadingIcon}
            </Pressable>
          ) : (
            <View
              style={[styles.leadingIcon, darkMode && styles.leadingIconDark]}
            >
              {leadingIcon}
            </View>
          )}
          <TextInput
            {...props}
            accessibilityHint={accessibilityHint}
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ ...accessibilityState, disabled }}
            editable={!disabled}
            onBlur={handleBlur}
            onFocus={handleFocus}
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.primary}
            style={[
              styles.input,
              darkMode && styles.inputDark,
              styles.inputWithIcon,
              disabled && styles.inputDisabled,
            ]}
          />
          {trailingAction}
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
          placeholderTextColor={palette.textMuted}
          selectionColor={palette.primary}
          style={[
            styles.input,
            darkMode && styles.inputDark,
            focused && !darkMode && styles.inputFocused,
            focused && darkMode && styles.inputFocusedDark,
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
  label: { letterSpacing: 0.65, textTransform: "uppercase" },
  input: {
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.resultCard,
    color: colors.text,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  inputDark: {
    backgroundColor: darkColors.surface,
    borderColor: darkColors.border,
    color: darkColors.text,
  },
  inputFrame: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.resultCard,
  },
  inputFrameDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  inputFrameFocusedDark: { borderColor: darkColors.focus },
  inputFrameDisabledDark: {
    backgroundColor: darkColors.disabled,
    borderColor: darkColors.disabledText,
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
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm,
    backgroundColor: colors.primaryMuted,
  },
  leadingIconDark: { backgroundColor: darkColors.primaryMuted },
  leadingIconAction: { borderWidth: 1, borderColor: colors.border },
  leadingIconActionDark: { borderColor: darkColors.border },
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
  inputFocusedDark: {
    borderWidth: 2,
    borderColor: darkColors.focus,
    paddingHorizontal: spacing.lg - 1,
    paddingVertical: spacing.md - 1,
  },
  inputDisabled: {
    backgroundColor: colors.disabled,
    color: colors.disabledText,
    borderColor: colors.disabledText,
  },
});
