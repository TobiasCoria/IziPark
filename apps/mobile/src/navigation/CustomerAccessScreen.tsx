import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AnimatedPressable,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
  Surface,
} from "../components";
import { colors, radii, spacing } from "../theme";
import type { RootStackScreenProps } from "./types";

type AccessMode = "sign-in" | "sign-up";

export function CustomerAccessScreen({
  navigation,
  route,
}: RootStackScreenProps<"CustomerAccess">) {
  const { configured, emailConfigured, session } = useAuth();
  const [mode, setMode] = useState<AccessMode>(route.params.mode ?? "sign-up");
  const creating = mode === "sign-up";
  const verb = creating ? "Crear cuenta" : "Iniciar sesión";

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <Action
          label="Volver"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        />
        <View style={styles.brandMark}>
          <BrandMark />
        </View>
        <AppText variant="label">IZIPARK</AppText>
      </View>

      <Surface elevated style={styles.intro}>
        <View style={styles.introIcon}>
          <AppIcon name="garage" size={24} color={colors.onPrimary} />
        </View>
        <AppText
          color="onPrimaryMuted"
          variant="caption"
          style={styles.eyebrow}
        >
          ACCESO DE CLIENTE
        </AppText>
        <AppText color="onPrimary" variant="display" style={styles.title}>
          {creating
            ? "Encontrá tu próximo lugar."
            : "Qué bueno verte de nuevo."}
        </AppText>
        <AppText color="onPrimaryMuted">
          {creating
            ? "Creá tu cuenta para preparar tus reservas, guardar tus datos y volver cuando lo necesites."
            : "Entrá a tu cuenta para continuar con tus viajes y estacionamientos."}
        </AppText>
      </Surface>

      <View style={styles.modeSwitch} accessibilityRole="tablist">
        <ModeButton
          label="Iniciar sesión"
          selected={!creating}
          onPress={() => setMode("sign-in")}
        />
        <ModeButton
          label="Crear cuenta"
          selected={creating}
          onPress={() => setMode("sign-up")}
        />
      </View>

      {session ? (
        <Surface style={styles.resumeCard}>
          <AppText variant="label">Ya tenés una sesión activa</AppText>
          <AppText color="muted" variant="caption">
            Podés continuar en el modo cliente con esta cuenta.
          </AppText>
          <Action
            label="Continuar como cliente"
            onPress={() =>
              navigation.reset({ index: 0, routes: [{ name: "Home" }] })
            }
          />
        </Surface>
      ) : null}

      <Surface style={styles.methods}>
        <AppText variant="title">{verb} con</AppText>
        <AppText color="muted" variant="caption">
          Elegí cómo querés acceder. Usá siempre la misma opción con la que
          registraste tu cuenta.
        </AppText>
        {emailConfigured ? (
          <Action
            label={`${verb} con email`}
            onPress={() =>
              navigation.navigate("EmailAuth", {
                mode,
                afterAuthRoute: "AccountHome",
              })
            }
          />
        ) : null}
        {configured ? (
          <Action
            label={`${verb} con celular`}
            variant={emailConfigured ? "secondary" : "primary"}
            onPress={() =>
              navigation.navigate("PhoneAuth", {
                mode,
                afterAuthRoute: "AccountHome",
              })
            }
          />
        ) : null}
        {!emailConfigured && !configured ? (
          <View style={styles.unavailable}>
            <AppText variant="label">Acceso en preparación</AppText>
            <AppText color="muted" variant="caption">
              Todavía no hay un método de autenticación configurado en este
              entorno.
            </AppText>
          </View>
        ) : null}
      </Surface>

      <AppText color="muted" variant="caption" style={styles.disclaimer}>
        Izipark está en versión de demostración. Las ubicaciones y la
        disponibilidad pueden no estar verificadas.
      </AppText>
    </Screen>
  );
}

function ModeButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <AnimatedPressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.modeButton, selected && styles.modeButtonSelected]}
    >
      <AppText color={selected ? "onPrimary" : "primary"} variant="label">
        {label}
      </AppText>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  brandRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  backButton: {
    position: "absolute",
    left: 0,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
  },
  brandMark: {
    width: 30,
    height: 32,
    overflow: "hidden",
    justifyContent: "center",
  },
  intro: {
    gap: spacing.md,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 28,
    backgroundColor: colors.primaryPressed,
  },
  introIcon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: "#26734F",
  },
  eyebrow: { fontWeight: "800", letterSpacing: 1 },
  title: { fontSize: 30, lineHeight: 36 },
  modeSwitch: {
    minHeight: 56,
    flexDirection: "row",
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryMuted,
  },
  modeButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
  },
  modeButtonSelected: { backgroundColor: colors.primary, elevation: 2 },
  methods: { gap: spacing.md, backgroundColor: colors.surface },
  resumeCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  unavailable: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  disclaimer: { textAlign: "center", paddingHorizontal: spacing.md },
});
