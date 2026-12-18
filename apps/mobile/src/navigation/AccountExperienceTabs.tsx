import { StyleSheet, View } from "react-native";

import { AnimatedPressable, AppIcon, AppText } from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import type { AccountExperience } from "./AppExperience";

export function AccountExperienceTabs({
  active,
  onChange,
}: {
  active: AccountExperience;
  onChange: (experience: AccountExperience) => void;
}) {
  const { darkMode } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
  return (
    <View
      accessibilityLabel="Tipo de cuenta"
      style={[
        styles.container,
        darkMode && { backgroundColor: palette.resultCard, borderColor: palette.resultCardBorder },
      ]}
    >
      <AnimatedPressable
        accessibilityRole="tab"
        accessibilityLabel="Cuenta de cliente"
        accessibilityState={{ selected: active === "client" }}
        onPress={() => onChange("client")}
        style={[styles.tab, active === "client" && styles.activeTab, active === "client" && { backgroundColor: palette.primary }]}
      >
        <AppIcon
          name="user"
          size={17}
          color={active === "client" ? palette.onPrimary : palette.primaryText}
        />
        <AppText
          color={active === "client" ? "onPrimary" : "primary"}
          variant="label"
        >
          Cliente
        </AppText>
      </AnimatedPressable>
      <AnimatedPressable
        accessibilityRole="tab"
        accessibilityLabel="Cuenta de anfitrión"
        accessibilityState={{ selected: active === "host" }}
        onPress={() => onChange("host")}
        style={[styles.tab, active === "host" && styles.activeTab, active === "host" && { backgroundColor: palette.primary }]}
      >
        <AppIcon
          name="garage"
          size={18}
          color={active === "host" ? palette.onPrimary : palette.primaryText}
        />
        <AppText
          color={active === "host" ? "onPrimary" : "primary"}
          variant="label"
        >
          Anfitrión
        </AppText>
      </AnimatedPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: spacing.xs,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.full,
    backgroundColor: colors.resultCard,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radii.full,
  },
  activeTab: { backgroundColor: colors.primary },
});
