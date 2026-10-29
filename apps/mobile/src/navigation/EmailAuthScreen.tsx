import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppText,
  BrandMark,
  Screen,
  Surface,
  TextField,
} from "../components";
import { colors, spacing } from "../theme";
import type { RootStackScreenProps } from "./types";
import { WhereToCard } from "./WhereToCard";

export function EmailAuthScreen({
  navigation,
  route,
}: RootStackScreenProps<"EmailAuth">) {
  const {
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
    requestPasswordReset,
    completePasswordReset,
  } = useAuth();
  const [mode, setMode] = useState(route.params.mode);
  const [stage, setStage] = useState<
    "form" | "verify-signup" | "verify-recovery"
  >("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const normalizedEmail = email.trim().toLowerCase();

  const run = async () => {
    setError("");
    setMessage("");
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setError("Ingresá un email válido.");
      return;
    }
    if (mode === "sign-in" && !password) {
      setError("Ingresá tu contraseña.");
      return;
    }
    if (mode === "sign-up" && password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "sign-in") {
        await signInWithEmail(normalizedEmail, password);
        navigation.reset({
          index: 0,
          routes: [{ name: route.params.afterAuthRoute ?? "AccountHome" }],
        });
      } else if (mode === "sign-up") {
        await signUpWithEmail(normalizedEmail, password);
        setStage("verify-signup");
        setMessage("Te enviamos un código. En desarrollo, revisá Mailpit.");
      } else {
        await requestPasswordReset(normalizedEmail);
        setStage("verify-recovery");
        setMessage(
          "Si el email pertenece a una cuenta, enviamos un código para restablecer la contraseña. Revisá Mailpit en desarrollo.",
        );
      }
    } catch (authError) {
      setError(toSpanishAuthError(authError));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError("");
    if (!/^\d{6}$/.test(code)) {
      setError("Ingresá el código de 6 números que recibiste.");
      return;
    }
    if (password.length < 8 || password !== confirmPassword) {
      setError(
        password.length < 8
          ? "La contraseña debe tener al menos 8 caracteres."
          : "Las contraseñas no coinciden.",
      );
      return;
    }
    setBusy(true);
    try {
      if (stage === "verify-signup") {
        await verifyEmailCode(normalizedEmail, code, "signup");
      } else {
        await completePasswordReset(normalizedEmail, code, password);
      }
      navigation.reset({
        index: 0,
        routes: [{ name: route.params.afterAuthRoute ?? "AccountHome" }],
      });
    } catch (authError) {
      setError(toSpanishAuthError(authError));
    } finally {
      setBusy(false);
    }
  };

  const title =
    stage !== "form"
      ? "Revisá tu email"
      : mode === "sign-up"
        ? "Crear cuenta"
        : mode === "recovery"
          ? "Recuperar acceso"
          : "Iniciar sesión";
  const accessLabel =
    route.params.afterAuthRoute === "HostReview"
      ? "ADMINISTRACIÓN · DEMO"
      : route.params.afterAuthRoute === "HostHome" ||
          route.params.afterAuthRoute === "HostSetup"
        ? "ACCESO DE ANFITRIÓN"
        : "ACCESO DE CLIENTE";

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label" style={styles.brandName}>
          IZIPARK
        </AppText>
      </View>
      <WhereToCard />
      <View style={styles.heading}>
        <AppText color="accent" variant="caption" style={styles.eyebrow}>
          {accessLabel}
        </AppText>
        <AppText color="primary" variant="display" style={styles.title}>
          {title}
        </AppText>
        <AppText color="muted">
          {stage === "form"
            ? "Usá tu email verificado y una contraseña segura."
            : `Ingresá el código enviado a ${normalizedEmail}.`}
        </AppText>
      </View>

      <Surface elevated style={styles.form}>
        {stage === "form" ? (
          <>
            <TextField
              autoCapitalize="none"
              autoComplete="email"
              disabled={busy}
              keyboardType="email-address"
              label="Email"
              onChangeText={setEmail}
              placeholder="nombre@correo.com"
              textContentType="emailAddress"
              value={email}
            />
            {mode !== "recovery" ? (
              <TextField
                autoCapitalize="none"
                disabled={busy}
                label="Contraseña"
                onChangeText={setPassword}
                placeholder="Al menos 8 caracteres"
                secureTextEntry
                textContentType={
                  mode === "sign-up" ? "newPassword" : "password"
                }
                value={password}
              />
            ) : null}
            <Action
              disabled={busy}
              label={
                busy
                  ? "Procesando…"
                  : mode === "sign-in"
                    ? "Iniciar sesión"
                    : mode === "sign-up"
                      ? "Crear cuenta"
                      : "Enviar código de recuperación"
              }
              onPress={() => void run()}
            />
            {mode === "sign-in" ? (
              <Action
                label="Olvidé mi contraseña"
                onPress={() => {
                  setMode("recovery");
                  setError("");
                }}
                variant="secondary"
              />
            ) : null}
            {mode !== "sign-in" ? (
              <Action
                label="Ya tengo cuenta: iniciar sesión"
                onPress={() => {
                  setMode("sign-in");
                  setError("");
                }}
                variant="secondary"
              />
            ) : null}
            {mode === "sign-in" ? (
              <Action
                label="Crear cuenta con email"
                onPress={() => {
                  setMode("sign-up");
                  setError("");
                }}
                variant="secondary"
              />
            ) : null}
          </>
        ) : (
          <>
            <TextField
              autoComplete="one-time-code"
              disabled={busy}
              hint="En desarrollo, el correo se captura en Mailpit."
              keyboardType="number-pad"
              label="Código de verificación"
              maxLength={6}
              onChangeText={(value) => setCode(value.replace(/\D/g, ""))}
              placeholder="000000"
              textContentType="oneTimeCode"
              value={code}
            />
            <TextField
              autoCapitalize="none"
              disabled={busy}
              label="Nueva contraseña"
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
              label={busy ? "Verificando…" : "Confirmar y continuar"}
              onPress={() => void verify()}
            />
            <Action
              disabled={busy}
              label="Volver"
              onPress={() => {
                setStage("form");
                setMessage("");
                setCode("");
              }}
              variant="secondary"
            />
          </>
        )}
      </Surface>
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
        label="Volver"
        onPress={() => navigation.goBack()}
        variant="secondary"
      />
    </Screen>
  );
}

function toSpanishAuthError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (
    /invalid login credentials|invalid_credentials/.test(message) ||
    code === "invalid_credentials"
  )
    return "Email o contraseña incorrectos.";
  if (
    /already registered|user_already_exists/.test(message) ||
    code === "user_already_exists"
  )
    return "Ese email ya tiene una cuenta. Iniciá sesión.";
  if (/email not confirmed/.test(message))
    return "Primero verificá tu email con el código que te enviamos.";
  if (/network request failed|fetch failed|networkerror/.test(message))
    return "No hay conexión con Supabase local. Revisá que esté iniciado.";
  if (error instanceof Error && error.message)
    return `No pudimos completar la operación: ${error.message}`;
  return "No pudimos completar la operación. Revisá los datos e intentá de nuevo.";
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
  brandName: { letterSpacing: 1.5 },
  heading: { gap: spacing.md },
  eyebrow: { fontWeight: "700", letterSpacing: 1.1 },
  title: { fontSize: 30, lineHeight: 36 },
  form: { gap: spacing.lg, backgroundColor: colors.resultCard },
  error: { color: "#A1352B" },
});
