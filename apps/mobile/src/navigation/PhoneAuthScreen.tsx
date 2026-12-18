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
  TextField,
} from "../components";
import { colors, radii, spacing } from "../theme";
import type { RootStackScreenProps } from "./types";

export function PhoneAuthScreen({
  navigation,
  route,
}: RootStackScreenProps<"PhoneAuth">) {
  const {
    configured,
    requestPhoneCode,
    verifyPhoneCode,
    setPassword: useAuthSetPassword,
  } = useAuth();
  const mode = route.params.mode;
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeRequested, setCodeRequested] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const normalizedPhone = phone.replace(/[\s().-]/g, "");
  const title = mode === "sign-up" ? "Crear cuenta" : "Iniciar sesión";
  const accessLabel =
    route.params.afterAuthRoute === "HostReview"
      ? "ADMINISTRACIÓN · DEMO"
      : route.params.afterAuthRoute === "HostHome" ||
          route.params.afterAuthRoute === "HostSetup"
        ? "ACCESO DE ANFITRIÓN"
        : "ACCESO DE CLIENTE";
  const progressTotal = mode === "sign-up" ? 3 : 2;
  const progressStep = mode === "sign-up"
    ? phoneVerified ? 3 : codeRequested ? 2 : 1
    : codeRequested ? 2 : 1;

  const sendCode = async () => {
    setError("");
    setMessage("");

    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      setError(
        "Ingresá el teléfono en formato internacional, por ejemplo +549…",
      );
      return;
    }
    if (normalizedPhone !== configuredTestPhone()) {
      setError(
        "Ingresá el único teléfono de prueba configurado para esta app.",
      );
      return;
    }

    setBusy(true);
    setMessage("Conectando con la autenticación local…");
    try {
      await requestPhoneCode(normalizedPhone, mode);
      setPhone(normalizedPhone);
      setCodeRequested(true);
      setMessage(
        "Solicitud aceptada. No se envía SMS: ingresá el código de prueba 123456.",
      );
    } catch (requestError) {
      setError(toSpanishAuthError(requestError));
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    setError("");
    setMessage("");

    if (!/^\d{6}$/.test(code)) {
      setError("El código debe tener 6 números.");
      return;
    }

    setBusy(true);
    try {
      await verifyPhoneCode(normalizedPhone, code);
      if (mode === "sign-up") {
        setPhoneVerified(true);
        setMessage(
          "Teléfono verificado. Ahora elegí una contraseña para tu cuenta.",
        );
      } else {
        setCompleted(true);
        setMessage(
          "Teléfono verificado. Tu sesión quedó iniciada en este dispositivo.",
        );
        navigation.reset({
          index: 0,
          routes: [{ name: route.params.afterAuthRoute ?? "AccountHome" }],
        });
      }
    } catch (verifyError) {
      setError(toSpanishAuthError(verifyError));
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    setError("");
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    try {
      await useAuthSetPassword(password);
      setCompleted(true);
      setMessage("Cuenta creada. Ya podés iniciar sesión con tu teléfono.");
      navigation.reset({
        index: 0,
        routes: [{ name: route.params.afterAuthRoute ?? "AccountHome" }],
      });
    } catch (passwordError) {
      setError(toSpanishAuthError(passwordError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Action
        label="Volver"
        variant="secondary"
        onPress={() => navigation.goBack()}
      />
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label" style={styles.brandName}>
          IZIPARK
        </AppText>
      </View>


      <View style={styles.heading}>
        <AppText color="accent" variant="caption" style={styles.eyebrow}>
          {accessLabel}
        </AppText>
        <View accessibilityLabel={`Paso ${progressStep} de ${progressTotal}`} style={styles.progressTrack}>
          {Array.from({ length: progressTotal }, (_, index) => (
            <View key={index} style={[styles.progressSegment, index < progressStep && styles.progressSegmentActive]} />
          ))}
        </View>
        <AppText color="primary" variant="display" style={styles.title}>
          {completed ? "¡Listo!" : title}
        </AppText>
        <AppText color="muted">
          {completed
            ? "Ya podés volver a tu recorrido."
            : phoneVerified && mode === "sign-up"
              ? "El teléfono ya está validado. Elegí una contraseña para terminar de crear la cuenta."
              : codeRequested
                ? `Ingresá el código de 6 dígitos para ${phone}.`
                : mode === "sign-up"
                  ? "Verificá tu teléfono para crear tu cuenta."
                  : "Verificá tu teléfono para acceder a tu cuenta."}
        </AppText>
      </View>

      {configured && !codeRequested && !completed ? (
        <AnimatedPressable
          accessibilityRole="button"
          onPress={() =>
            navigation.setParams({
              mode: mode === "sign-up" ? "sign-in" : "sign-up",
            })
          }
          style={({ pressed }) => [
            styles.modeSwitch,
            pressed && styles.modeSwitchPressed,
          ]}
        >
          <AppText color="muted" variant="caption">
            {mode === "sign-up"
              ? "¿Ya tenés cuenta?"
              : "¿Todavía no tenés cuenta?"}
          </AppText>
          <AppText color="primary" variant="label">
            {mode === "sign-up" ? "Iniciar sesión" : "Crear cuenta"}
          </AppText>
        </AnimatedPressable>
      ) : null}

      {!configured ? (
        <Surface style={styles.setupCard}>
          <View style={styles.setupIcon}>
            <AppIcon name="info" color={colors.mapDestination} />
          </View>
          <AppText variant="label">
            Falta conectar el proyecto de autenticación
          </AppText>
          <AppText color="muted" variant="caption">
            Todavía no pedimos ni enviamos teléfonos. Copiá
            apps/mobile/.env.example como apps/mobile/.env y completá la URL y
            la clave publicable del proyecto Supabase. Configurá primero un
            teléfono de prueba y su código fijo en Supabase; el envío real de
            SMS debe permanecer desactivado.
          </AppText>
        </Surface>
      ) : null}

      {configured && !completed ? (
        <Surface elevated style={styles.form}>
          {phoneVerified && mode === "sign-up" ? (
            <>
              <TextField
                autoCapitalize="none"
                disabled={busy}
                label="Elegí una contraseña"
                onChangeText={setPassword}
                placeholder="Al menos 8 caracteres"
                secureTextEntry
                textContentType="newPassword"
                value={password}
              />
              <TextField
                autoCapitalize="none"
                disabled={busy}
                label="Repetí la contraseña"
                onChangeText={setConfirmPassword}
                placeholder="Volvé a ingresarla"
                secureTextEntry
                textContentType="newPassword"
                value={confirmPassword}
              />
              <Action
                disabled={busy}
                label={busy ? "Guardando…" : "Crear cuenta"}
                onPress={() => void savePassword()}
              />
            </>
          ) : !codeRequested ? (
            <>
              <TextField
                autoCapitalize="none"
                autoCorrect={false}
                disabled={busy}
                hint="Usá el formato internacional con + y código de país."
                keyboardType="phone-pad"
                label="Teléfono"
                onChangeText={setPhone}
                placeholder="+549…"
                textContentType="telephoneNumber"
                value={phone}
              />
              <Action
                disabled={busy}
                label={busy ? "Solicitando código…" : "Continuar con teléfono"}
                onPress={() => void sendCode()}
              />
            </>
          ) : (
            <>
              <TextField
                autoComplete="one-time-code"
                disabled={busy}
                hint="Ingresá el código de prueba definido en Supabase."
                keyboardType="number-pad"
                label="Código de verificación"
                maxLength={6}
                onChangeText={(value) => setCode(value.replace(/\D/g, ""))}
                placeholder="000000"
                textContentType="oneTimeCode"
                value={code}
              />
              <Action
                disabled={busy}
                label={busy ? "Verificando…" : "Verificar teléfono"}
                onPress={() => void verifyCode()}
              />
              <Action
                disabled={busy}
                label="Volver al teléfono"
                onPress={() => {
                  setCodeRequested(false);
                  setCode("");
                  setMessage("");
                  setError("");
                }}
                variant="secondary"
              />
            </>
          )}
        </Surface>
      ) : null}

      {error ? (
        <AppText accessibilityRole="alert" style={styles.error}>
          {error}
        </AppText>
      ) : null}
      {message ? (
        <AppText
          accessibilityLiveRegion="polite"
          color="primary"
          variant="caption"
        >
          {message}
        </AppText>
      ) : null}

      <Action
        label={completed || !configured ? "Volver" : "Cancelar"}
        onPress={() => navigation.goBack()}
        variant="secondary"
      />
    </Screen>
  );
}

function toSpanishAuthError(error: unknown) {
  if (
    error instanceof Error &&
    error.message.startsWith("Solo está habilitado")
  ) {
    return error.message;
  }

  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (
    code === "unsupported_provider" ||
    /sms.*provider.*(disabled|missing|not enabled)|phone.*provider.*(disabled|missing|not enabled)/.test(
      message,
    ) ||
    /phone.{0,30}(disabled|provider)|sms.{0,30}(disabled|provider)|provider.{0,30}(disabled|enabled)/.test(
      message,
    )
  ) {
    return "La verificación telefónica local sigue desactivada. Reiniciá Supabase con npm run supabase:stop y npm run supabase:start, y volvé a intentar.";
  }
  if (/network request failed|fetch failed|networkerror/.test(message)) {
    return "No hay conexión con Supabase local. Confirmá que esté activo y que la app use http://10.0.2.2:54321.";
  }
  if (error instanceof Error && error.message) {
    return `Supabase respondió: ${error.message}`;
  }

  if (
    code === "over_request_rate_limit" ||
    code === "over_sms_send_rate_limit"
  ) {
    return "Se pidieron demasiados códigos. Esperá un momento antes de volver a intentar.";
  }
  if (code === "otp_expired" || code === "otp_disabled") {
    return "El código venció o ya no es válido. Solicitá uno nuevo.";
  }
  if (code === "invalid_credentials" || code === "user_not_found") {
    return "No encontramos una cuenta con ese teléfono. Revisá el número o creá una cuenta.";
  }
  if (code === "user_already_exists") {
    return "Ese teléfono ya tiene una cuenta. Elegí Iniciar sesión.";
  }

  return "No pudimos completar la verificación. Revisá la conexión y los datos e intentá de nuevo.";
}

function configuredTestPhone() {
  return process.env.EXPO_PUBLIC_SUPABASE_TEST_PHONE?.replace(/[\s().-]/g, "");
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  brandRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandName: {
    letterSpacing: 1.5,
  },
  heading: {
    gap: spacing.md,
  },
  progressTrack: { flexDirection: "row", gap: spacing.xs },
  progressSegment: { height: 4, flex: 1, borderRadius: radii.full, backgroundColor: colors.border },
  progressSegmentActive: { backgroundColor: colors.primary },
  modeSwitch: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    elevation: 1,
  },
  modeSwitchPressed: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primaryPressed,
  },
  eyebrow: {
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
  },
  setupCard: {
    gap: spacing.md,
    backgroundColor: colors.infoSurface,
    borderColor: colors.infoBorder,
  },
  setupIcon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.infoMuted,
  },
  form: {
    gap: spacing.lg,
    backgroundColor: colors.resultCard,
  },
  error: {
    color: "#A1352B",
  },
});
