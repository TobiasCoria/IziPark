import { useCallback, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";

import { useAuth } from "../auth/AuthProvider";
import type { UserProfile } from "../auth/AuthProvider";
import {
  Action,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
  Surface,
  TextField,
} from "../components";
import { colors, spacing } from "../theme";
import type { DemoHostSpot } from "./demoHostSpots";
import { loadDemoHostSpots } from "./demoHostSpots";
import type { RootStackScreenProps } from "./types";

const emptyProfile: UserProfile = {
  first_name: "",
  last_name: "",
  birth_date: "",
  locality: "",
  car_model: "",
};

export function HostAccountScreen({
  navigation,
}: RootStackScreenProps<"HostAccount">) {
  const { session, signOut, loadProfile, updateProfile } = useAuth();
  const [profile, setProfile] = useState(emptyProfile);
  const [savedProfile, setSavedProfile] = useState(emptyProfile);
  const [spots, setSpots] = useState<DemoHostSpot[]>([]);
  const [busy, setBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);
  const email = session?.user.email ?? "";
  const phone = session?.user.phone ?? "";
  const emailVerified = Boolean(session?.user.email_confirmed_at);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadProfile()
        .then((next) => {
          if (active) {
            setProfile(next);
            setSavedProfile(next);
          }
        })
        .catch(() => undefined);
      const userId = session?.user.id;
      if (userId)
        void loadDemoHostSpots().then((all) => {
          if (active)
            setSpots(
              all.filter(
                (spot) => spot.ownerId === userId && spot.source === "host",
              ),
            );
        });
      return () => {
        active = false;
      };
    }, [loadProfile, session?.user.id]),
  );

  const saveHostProfile = async () => {
    setProfileError("");
    setProfileMessage("");
    setProfileBusy(true);
    try {
      await updateProfile(profile);
      setSavedProfile(profile);
      setEditingProfile(false);
      setProfileMessage("Guardamos tus datos de anfitrión.");
    } catch {
      setProfileError(
        "No pudimos guardar el perfil. Revisá que la migración de perfiles esté aplicada.",
      );
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
      navigation.reset({ index: 0, routes: [{ name: "Welcome" }] });
    } catch {
      Alert.alert(
        "No pudimos cerrar sesión",
        "Revisá la conexión e intentá de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const name =
    [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
    "Titular de la cuenta";
  const attentionCount = spots.filter(
    (spot) => spot.status === "changes_requested",
  ).length;
  const hostStatus = spots.length
    ? `${spots.length} ${spots.length === 1 ? "publicación" : "publicaciones"}`
    : "Sin publicaciones todavía";

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <BrandMark />
        <View style={styles.brandCopy}>
          <AppText variant="label">IZIPARK</AppText>
          <AppText color="muted" variant="caption">
            CUENTA DE ANFITRIÓN
          </AppText>
        </View>
      </View>
      <Surface style={styles.identityCard}>
        <View style={styles.avatar}>
          <AppIcon name="user" size={28} color={colors.primary} />
        </View>
        <View style={styles.identityCopy}>
          <AppText variant="title">{name}</AppText>
          <AppText color="muted" variant="caption">
            {email || phone || "Acceso Izipark"}
          </AppText>
        </View>
      </Surface>
      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        TU ACTIVIDAD COMO ANFITRIÓN
      </AppText>
      <Surface style={styles.card}>
        <AppText variant="title">Publicaciones</AppText>
        <InfoRow label="En tu cuenta" value={hostStatus} />
        {attentionCount ? (
          <AppText color="accent" variant="caption">
            {attentionCount} necesita revisión tuya
          </AppText>
        ) : null}
        <Action
          label="Ver mis garages"
          variant="secondary"
          onPress={() => navigation.navigate("HostSetup")}
        />
      </Surface>
      <Surface style={styles.card}>
        <AppText variant="title">Perfil de anfitrión</AppText>
        {editingProfile ? (
          <>
            <View style={styles.row}>
              <View style={styles.half}>
                <TextField
                  disabled={profileBusy}
                  label="Nombre"
                  value={profile.first_name}
                  onChangeText={(v) =>
                    setProfile((current) => ({ ...current, first_name: v }))
                  }
                  placeholder="Tu nombre"
                />
              </View>
              <View style={styles.half}>
                <TextField
                  disabled={profileBusy}
                  label="Apellido"
                  value={profile.last_name}
                  onChangeText={(v) =>
                    setProfile((current) => ({ ...current, last_name: v }))
                  }
                  placeholder="Tu apellido"
                />
              </View>
            </View>
            <TextField
              disabled={profileBusy}
              label="Localidad"
              value={profile.locality}
              onChangeText={(v) =>
                setProfile((current) => ({ ...current, locality: v }))
              }
              placeholder="Rosario"
            />
            {profileError ? (
              <AppText accessibilityRole="alert" style={styles.error}>
                {profileError}
              </AppText>
            ) : null}
            <Action
              disabled={profileBusy}
              label={profileBusy ? "Guardando…" : "Guardar perfil"}
              onPress={() => void saveHostProfile()}
            />
            <Action
              disabled={profileBusy}
              label="Cancelar"
              variant="secondary"
              onPress={() => {
                setProfile(savedProfile);
                setEditingProfile(false);
                setProfileError("");
              }}
            />
          </>
        ) : (
          <>
            <InfoRow label="Titular" value={name} />
            <InfoRow
              label="Localidad"
              value={profile.locality || "Sin completar"}
            />
            <Action
              label="Editar perfil"
              variant="secondary"
              onPress={() => {
                setProfileMessage("");
                setEditingProfile(true);
              }}
            />
          </>
        )}
        {profileMessage ? (
          <AppText color="primary" variant="caption">
            {profileMessage}
          </AppText>
        ) : null}
      </Surface>
      <Surface style={styles.card}>
        <AppText variant="title">Acceso y contacto</AppText>
        <InfoRow label="Teléfono" value={phone || "No vinculado"} />
        <InfoRow label="Email de acceso" value={email || "No vinculado"} />
        <AppText color="muted" variant="caption">
          {emailVerified
            ? "Email validado."
            : "El email de acceso todavía no está validado."}
        </AppText>
      </Surface>
      <Surface style={styles.card}>
        <AppText variant="title">Cobros y retiros</AppText>
        <AppText color="muted" variant="caption">
          Consultá el saldo, agregá un alias de prueba y recorré una solicitud
          de retiro simulada.
        </AppText>
        <Action
          label="Abrir cobros y retiros"
          variant="secondary"
          onPress={() => navigation.navigate("HostPayouts")}
        />
      </Surface>
      <Surface style={styles.card}>
        <AppText variant="title">Ayuda y reportes</AppText>
        <AppText color="muted" variant="caption">
          Informá un error de la app, de tu cuenta o de una publicación.
        </AppText>
        <Action
          label="Reportar un problema"
          variant="secondary"
          onPress={() =>
            navigation.navigate("ReportIssue", {
              sourceScreen: "HostAccount",
              category: "app_problem",
            })
          }
        />
      </Surface>
      <Surface style={styles.notice}>
        <AppText variant="label">Identidad del anfitrión</AppText>
        <AppText color="muted" variant="caption">
          La validación de identidad de esta versión es simulada. No guardamos
          DNI real ni acreditamos titularidad del garage.
        </AppText>
      </Surface>
      <Action
        label="Cambiar a experiencia cliente"
        variant="secondary"
        onPress={() => navigation.navigate("Home")}
      />
      <Action
        disabled={busy}
        label={busy ? "Cerrando sesión…" : "Cerrar sesión"}
        variant="secondary"
        onPress={() => void handleSignOut()}
      />
    </Screen>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <AppText color="muted" variant="caption">
        {label}
      </AppText>
      <AppText variant="label" numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  brandCopy: { gap: spacing.xs },
  identityCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.resultCard,
  },
  avatar: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 28,
    backgroundColor: colors.primaryMuted,
  },
  identityCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  groupHeading: { marginTop: spacing.sm, fontWeight: "700", letterSpacing: 1 },
  card: { gap: spacing.md, backgroundColor: colors.resultCard },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.primaryMuted,
  },
  row: { flexDirection: "row", gap: spacing.md },
  half: { flex: 1, minWidth: 0 },
  error: { color: "#8E2D25" },
  infoRow: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
