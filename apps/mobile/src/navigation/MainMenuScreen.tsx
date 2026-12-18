import { StyleSheet, View } from "react-native";

import {
  AnimatedPressable,
  AppIcon,
  AppText,
  Screen,
  Surface,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import type { RootStackScreenProps } from "./types";

export function MainMenuScreen({
  navigation,
}: RootStackScreenProps<"MainMenu">) {
  const { activeExperience, hostAccountActive, darkMode } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
  const entries = [
    {
      icon: "microphone" as const,
      title: "Copilot",
      detail: "Buscá estacionamiento hablando o escribiendo.",
      onPress: () =>
        navigation.navigate("Copilot", {
          hostMode: hostAccountActive && activeExperience === "host",
        }),
    },
    {
      icon: "list" as const,
      title: "Guardados",
      detail: "Volvé a tus lugares y estacionamientos favoritos.",
      onPress: () => navigation.navigate("ClientFavorites"),
    },
    {
      icon: "user" as const,
      title: "Mi cuenta",
      detail: "Perfil, vehículos, preferencias y movimientos.",
      onPress: () => {
        if (hostAccountActive && activeExperience === "host") {
          navigation.navigate("HostAccount");
        } else {
          navigation.navigate("AccountHome");
        }
      },
    },
  ];

  return (
    <Screen
      scrollable
      contentStyle={[styles.screen, darkMode && styles.screenDark]}
    >
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel="Volver al mapa"
        onPress={() => navigation.goBack()}
        style={({ pressed }) => [
          styles.backButton,
          darkMode && styles.backButtonDark,
          pressed && styles.pressed,
        ]}
      >
        <AppIcon name="arrow-left" size={22} color={darkMode ? darkColors.accent : colors.primary} />
        <AppText variant="label">Mapa</AppText>
      </AnimatedPressable>

      <View style={[styles.heading, darkMode && styles.headingDark]}>
        <View style={styles.headingEyebrow}>
          <View style={[styles.statusDot, darkMode && styles.statusDotDark]} />
          <AppText color="primary" variant="overline">
            CENTRO DE NAVEGACIÓN
          </AppText>
        </View>
        <AppText variant="subtitle">¿A dónde vamos?</AppText>
        <AppText color="muted" variant="caption">
          Tus accesos, listos para el próximo recorrido.
        </AppText>
      </View>

      <View style={styles.entries}>
        {entries.map((entry, index) => (
          <AnimatedPressable
            key={entry.title}
            accessibilityRole="button"
            accessibilityLabel={entry.title}
            onPress={entry.onPress}
            pressScale={0.985}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <Surface
              elevated
              style={[styles.entry, darkMode && styles.entryDark]}
            >
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: palette.primaryMuted },
                ]}
              >
                <AppIcon
                  name={entry.icon}
                  size={18}
                  color={darkMode ? darkColors.primaryText : colors.primary}
                />
              </View>
              <View style={styles.entryCopy}>
                <AppText variant="label">{entry.title}</AppText>
                <AppText color="muted" variant="caption" numberOfLines={1}>
                  {entry.detail}
                </AppText>
              </View>
              <AppText
                color="muted"
                variant="overline"
                style={styles.entryIndex}
              >
                {String(index + 1).padStart(2, "0")}
              </AppText>
              <AppIcon
                name="arrow-right"
                size={15}
                color={palette.textMuted}
              />
            </Surface>
          </AnimatedPressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  screenDark: { backgroundColor: darkColors.background },
  backButton: {
    alignSelf: "flex-start",
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  backButtonDark: {
    borderColor: darkColors.accent,
    backgroundColor: darkColors.surface,
  },
  heading: { gap: spacing.xs },
  headingDark: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: darkColors.border,
    borderRadius: radii.xl,
    backgroundColor: darkColors.surface,
  },
  headingEyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  statusDotDark: { backgroundColor: darkColors.accentStrong },
  entries: { gap: spacing.sm },
  entry: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
  },
  entryDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  iconBadge: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
  },
  entryCopy: { flex: 1, minWidth: 0, gap: 2 },
  entryIndex: { fontSize: 10, letterSpacing: 1 },
  pressed: { opacity: 0.82 },
});
