import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
  Surface,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import type { RootStackScreenProps } from "./types";

type AccessMode = "sign-in" | "sign-up";

export function CustomerAccessScreen({
  navigation,
  route,
}: RootStackScreenProps<"CustomerAccess">) {
  const { configured, emailConfigured, session } = useAuth();
  const { darkMode } = useAppExperience();
  const [mode, setMode] = useState<AccessMode>(route.params.mode ?? "sign-up");
  const afterAuthRoute = route.params.afterAuthRoute ?? "AccountHome";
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
        <BrandMark />
        <AppText variant="label">IZIPARK</AppText>
      </View>

      {session ? (
        <Surface style={styles.resumeCard}>
          <AppText variant="label">Ya tenés una sesión activa</AppText>
          <AppText color="muted" variant="caption">
            Podés continuar en Izipark con esta cuenta.
          </AppText>
          <Action
            label="Continuar en Izipark"
            onPress={() =>
              navigation.reset({ index: 0, routes: [{ name: "Home" }] })
            }
          />
        </Surface>
      ) : null}

      <Surface elevated style={styles.methods}>
        <View style={styles.introIcon}>
          <AppIcon name="garage" size={24} color={colors.onPrimary} />
        </View>
        <AppText
          color="primary"
          variant="caption"
          style={styles.methodsEyebrow}
        >
          TU CUENTA IZIPARK
        </AppText>
        <AppText variant="display" style={styles.title}>
          {creating
            ? "Encontrá tu próximo lugar."
            : "Qué bueno verte de nuevo."}
        </AppText>
        <AppText color="muted" variant="caption">
          {creating
            ? "Creá tu cuenta para preparar tus reservas y guardar tus datos."
            : "Entrá para continuar con tus viajes y estacionamientos."}
        </AppText>
        <AppText
          color="primary"
          variant="caption"
          style={styles.methodsEyebrow}
        >
          {creating ? "CREÁ TU CUENTA CON" : "INICIÁ SESIÓN CON"}
        </AppText>
        {emailConfigured ? (
          <Action
            label={`${verb} con email`}
            onPress={() =>
              navigation.navigate("EmailAuth", {
                mode,
                afterAuthRoute,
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
                afterAuthRoute,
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
        <View
          style={[styles.socialDivider, darkMode && styles.socialDividerDark]}
        >
          <View
            style={[styles.dividerLine, darkMode && styles.dividerLineDark]}
          />
          <AppText color="muted" variant="caption">
            MÉTODOS SOCIALES · PRÓXIMAMENTE
          </AppText>
          <View
            style={[styles.dividerLine, darkMode && styles.dividerLineDark]}
          />
        </View>
        <View style={styles.socialRow}>
          <SocialMethod name="Google" darkMode={darkMode} />
          <SocialMethod name="Apple" darkMode={darkMode} />
          <SocialMethod name="Facebook" darkMode={darkMode} />
        </View>
        <AppText color="muted" variant="caption" style={styles.socialHint}>
          Aún no están disponibles. Usá email o celular para ingresar.
        </AppText>
        <View
          style={[styles.accountPrompt, darkMode && styles.accountPromptDark]}
        >
          <AppText color="muted" variant="caption">
            {creating ? "¿Ya tenés cuenta?" : "¿Sos nuevo en Izipark?"}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => setMode(creating ? "sign-in" : "sign-up")}
            style={styles.modeLink}
          >
            <AppText color="primary" variant="label">
              {creating ? "Iniciar sesión" : "Crear cuenta"}
            </AppText>
          </Pressable>
        </View>
      </Surface>

      <AppText color="muted" variant="caption" style={styles.disclaimer}>
        Izipark está en versión de demostración. Las ubicaciones y la
        disponibilidad pueden no estar verificadas.
      </AppText>
    </Screen>
  );
}

function SocialMethod({
  name,
  darkMode,
}: {
  name: "Google" | "Apple" | "Facebook";
  darkMode: boolean;
}) {
  return (
    <View
      accessibilityLabel={`${name}, próximamente`}
      accessibilityRole="text"
      style={[styles.socialMethod, darkMode && styles.socialMethodDark]}
    >
      <SocialLogo name={name} darkMode={darkMode} />
      <AppText color="muted" variant="caption">
        {name}
      </AppText>
    </View>
  );
}

function SocialLogo({
  name,
  darkMode,
}: {
  name: "Google" | "Apple" | "Facebook";
  darkMode: boolean;
}) {
  if (name === "Google") {
    return (
      <Svg
        width={22}
        height={22}
        viewBox="0 0 48 48"
        accessibilityLabel="Google"
      >
        <Path
          fill="#4285F4"
          d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z"
        />
        <Path
          fill="#34A853"
          d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.5H5.8v5.3A20 20 0 0 0 24 44Z"
        />
        <Path
          fill="#FBBC05"
          d="M12.6 27.5a12 12 0 0 1 0-7.1v-5.3H5.8a20 20 0 0 0 0 17.7l6.8-5.3Z"
        />
        <Path
          fill="#EA4335"
          d="M24 12c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.5 18.7 12 24 12Z"
        />
      </Svg>
    );
  }
  if (name === "Facebook") {
    return (
      <Svg
        width={22}
        height={22}
        viewBox="0 0 24 24"
        accessibilityLabel="Facebook"
      >
        <Path
          fill="#1877F2"
          d="M24 12a12 12 0 1 0-13.875 11.85v-8.38H7.08V12h3.045V9.356c0-3.005 1.79-4.665 4.532-4.665 1.312 0 2.686.234 2.686.234v2.953h-1.513c-1.49 0-1.955.925-1.955 1.873V12h3.328l-.532 3.47h-2.796v8.38A12.002 12.002 0 0 0 24 12Z"
        />
      </Svg>
    );
  }
  const appleFill = darkMode ? "#F4F7F4" : "#17231B";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityLabel="Apple">
      <Path
        fill={appleFill}
        d="M16.7 12.8c0-2 1.6-3 1.7-3.1a3.7 3.7 0 0 0-2.9-1.6c-1.2-.1-2.4.7-3 .7s-1.6-.7-2.6-.7a3.9 3.9 0 0 0-3.3 2c-1.4 2.4-.4 5.9 1 7.8.7.9 1.4 1.9 2.4 1.9s1.3-.6 2.5-.6 1.6.6 2.6.6 1.7-.9 2.3-1.8a8 8 0 0 0 1-2.1 3.4 3.4 0 0 1-1.7-3.1ZM14.7 6.8a3.7 3.7 0 0 0 .9-2.6 3.8 3.8 0 0 0-2.4 1.2 3.5 3.5 0 0 0-.9 2.5 3.2 3.2 0 0 0 2.4-1.1Z"
      />
    </Svg>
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
  introIcon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  eyebrow: { fontWeight: "800", letterSpacing: 1, color: colors.primary },
  title: { fontSize: 30, lineHeight: 36 },
  methods: {
    gap: spacing.md,
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderColor: colors.resultCardBorder,
    borderRadius: 28,
  },
  methodsEyebrow: { fontWeight: "800", letterSpacing: 1 },
  socialDivider: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  socialDividerDark: {},
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  dividerLineDark: { backgroundColor: darkColors.border },
  socialRow: { flexDirection: "row", gap: spacing.sm },
  socialMethod: {
    flex: 1,
    minHeight: 70,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.secondarySurface,
    opacity: 0.76,
  },
  socialMethodDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.secondarySurface,
  },
  socialHint: { textAlign: "center", marginTop: -spacing.xs },
  accountPrompt: {
    marginTop: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.xs,
  },
  accountPromptDark: { borderTopColor: darkColors.border },
  modeLink: { padding: spacing.xs },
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
