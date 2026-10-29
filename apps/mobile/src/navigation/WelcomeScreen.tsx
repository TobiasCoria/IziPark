import { StyleSheet, View } from "react-native";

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
import type { RootStackScreenProps } from "./types";

export function WelcomeScreen({ navigation }: RootStackScreenProps<"Welcome">) {
  const { configured, emailConfigured, loading } = useAuth();

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <BrandMark />
        <View style={styles.brandCopy}>
          <AppText variant="label" style={styles.brandName}>
            IZIPARK
          </AppText>
          <AppText color="muted" variant="caption">
            Rosario, Santa Fe
          </AppText>
        </View>
        <View style={styles.modePill}>
          <View style={styles.modeDot} />
          <AppText color="primary" variant="caption">
            EXPLORACIÓN
          </AppText>
        </View>
      </View>

      <Surface elevated style={styles.hero}>
        <ParkingIllustration />
        <View style={styles.heroCopy}>
          <AppText color="onPrimary" variant="caption" style={styles.eyebrow}>
            TU PRÓXIMO LUGAR, MÁS CERCA
          </AppText>
          <AppText color="onPrimary" variant="display" style={styles.title}>
            Encontrá dónde estacionar.
          </AppText>
          <AppText color="onPrimaryMuted" style={styles.description}>
            Explorá opciones cerca de tu destino y compará cada alternativa con
            claridad.
          </AppText>
        </View>
      </Surface>

      {configured || emailConfigured ? (
        <Surface elevated style={styles.customerCard}>
          <AppText
            color="onPrimary"
            variant="caption"
            style={styles.customerEyebrow}
          >
            ESPACIO DE CLIENTE
          </AppText>
          <AppText
            color="onPrimary"
            variant="title"
            style={styles.customerTitle}
          >
            Tu próximo estacionamiento empieza acá.
          </AppText>
          <AppText color="onPrimaryMuted" variant="caption">
            {loading
              ? "Estamos recuperando tu sesión…"
              : "Iniciá sesión para continuar como cliente. También podés crear tu cuenta."}
          </AppText>
          {!loading ? (
            <>
              {emailConfigured ? (
                <Action
                  label="Iniciar sesión como cliente"
                  onPress={() =>
                    navigation.navigate("CustomerAccess", { mode: "sign-in" })
                  }
                  variant="secondary"
                  style={styles.customerMainAction}
                />
              ) : configured ? (
                <Action
                  label="Iniciar sesión como cliente"
                  onPress={() =>
                    navigation.navigate("CustomerAccess", { mode: "sign-in" })
                  }
                  variant="secondary"
                  style={styles.customerMainAction}
                />
              ) : null}
              {emailConfigured && configured ? (
                <Action
                  label="Elegir otro método de acceso"
                  onPress={() =>
                    navigation.navigate("CustomerAccess", { mode: "sign-in" })
                  }
                  variant="secondary"
                  style={styles.customerAltAction}
                />
              ) : null}
              <Action
                label="Crear cuenta de cliente"
                onPress={() =>
                  navigation.navigate("CustomerAccess", { mode: "sign-up" })
                }
                variant="secondary"
                style={styles.customerAltAction}
              />
            </>
          ) : null}
        </Surface>
      ) : (
        <Surface elevated style={styles.customerCard}>
          <AppText
            color="onPrimary"
            variant="caption"
            style={styles.customerEyebrow}
          >
            ESPACIO DE CLIENTE
          </AppText>
          <AppText
            color="onPrimary"
            variant="title"
            style={styles.customerTitle}
          >
            Tu próximo estacionamiento empieza acá.
          </AppText>
          <AppText color="onPrimaryMuted" variant="caption">
            Primero hay que vincular el proyecto Supabase y cargar un teléfono
            de prueba. La app todavía no pide datos personales ni envía SMS.
          </AppText>
          <Action
            label="Crear cuenta de cliente"
            onPress={() =>
              navigation.navigate("CustomerAccess", { mode: "sign-up" })
            }
            variant="secondary"
            style={styles.customerMainAction}
          />
        </Surface>
      )}

      <Surface style={styles.hostCard}>
        <AppText color="onPrimary" variant="caption" style={styles.eyebrow}>
          ¿TENÉS UNA COCHERA?
        </AppText>
        <AppText color="onPrimary" variant="title">
          Publicala en Izipark
        </AppText>
        <AppText color="onPrimaryMuted" variant="caption">
          Entrá como anfitrión para cargar tu garage y enviarlo a revisión.
        </AppText>
        <Action
          label="Entrar o crear cuenta de anfitrión"
          onPress={() => navigation.navigate("HostHome")}
          variant="secondary"
          style={styles.hostAction}
        />
      </Surface>

      {emailConfigured ? (
        <Surface style={styles.adminCard}>
          <AppText variant="label">Administración · demo</AppText>
          <AppText color="muted" variant="caption">
            Acceso a revisión interna de publicaciones y catálogo para recorrer
            el prototipo.
          </AppText>
          <Action
            label="Entrar a administración de prueba"
            variant="secondary"
            onPress={() =>
              navigation.navigate("EmailAuth", {
                mode: "sign-in",
                afterAuthRoute: "HostReview",
              })
            }
          />
        </Surface>
      ) : null}

      <View style={styles.footer}>
        <AppText color="muted" variant="caption" style={styles.footerText}>
          BUSCÁ · COMPARÁ · ELEGÍ TU DESTINO
        </AppText>
      </View>
    </Screen>
  );
}

export function ParkingIllustration() {
  return (
    <View accessible={false} style={styles.illustration}>
      <View style={styles.roadVertical} />
      <View style={styles.roadHorizontal} />
      <View style={styles.route} />
      <View style={styles.pin}>
        <View style={styles.pinCenter} />
      </View>
      <View style={styles.parkingSign}>
        <AppText color="primary" variant="title" style={styles.parkingLetter}>
          P
        </AppText>
      </View>
      <View style={styles.car}>
        <View style={styles.carRoof} />
        <View style={styles.carWindow} />
        <View style={[styles.wheel, styles.wheelLeft]} />
        <View style={[styles.wheel, styles.wheelRight]} />
      </View>
      <View style={styles.destinationBadge}>
        <AppIcon name="pin" size={14} color={colors.onPrimary} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: "center",
    gap: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandCopy: {
    gap: 2,
  },
  brandName: {
    letterSpacing: 1.5,
  },
  modePill: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginLeft: "auto",
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  modeDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  hero: {
    overflow: "hidden",
    gap: spacing.lg,
    padding: spacing.lg,
    borderColor: colors.primaryPressed,
    borderRadius: 28,
    backgroundColor: colors.primaryPressed,
  },
  illustration: {
    position: "relative",
    height: 118,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#3C795B",
    borderRadius: radii.lg,
    backgroundColor: "#175B3C",
  },
  roadVertical: {
    position: "absolute",
    top: -62,
    left: "43%",
    width: 50,
    height: 220,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "#8AB49B",
    backgroundColor: "#286C4C",
    transform: [{ rotate: "24deg" }],
  },
  roadHorizontal: {
    position: "absolute",
    top: 56,
    left: -18,
    right: -18,
    height: 34,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#8AB49B",
    backgroundColor: "#286C4C",
    transform: [{ rotate: "-12deg" }],
  },
  route: {
    position: "absolute",
    top: 56,
    left: "24%",
    width: "48%",
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accentStrong,
    transform: [{ rotate: "-24deg" }],
  },
  pin: {
    position: "absolute",
    top: 32,
    left: "22%",
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.accentMuted,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  pinCenter: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  parkingSign: {
    position: "absolute",
    top: 18,
    right: "18%",
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.infoBorder,
    borderRadius: 10,
    backgroundColor: colors.infoMuted,
    transform: [{ rotate: "6deg" }],
  },
  parkingLetter: {
    fontSize: 25,
    lineHeight: 30,
    fontWeight: "800",
  },
  car: {
    position: "absolute",
    right: "30%",
    bottom: 14,
    width: 54,
    height: 27,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#BFD4C5",
    borderRadius: 10,
    backgroundColor: colors.primaryMuted,
    transform: [{ rotate: "-10deg" }],
  },
  carRoof: {
    width: 29,
    height: 16,
    borderRadius: 6,
    backgroundColor: colors.infoMuted,
  },
  carWindow: {
    position: "absolute",
    width: 17,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.surface,
  },
  wheel: {
    position: "absolute",
    bottom: -3,
    width: 9,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.textMuted,
  },
  wheelLeft: {
    left: 8,
  },
  wheelRight: {
    right: 8,
  },
  destinationBadge: {
    position: "absolute",
    right: 19,
    bottom: 10,
    width: 27,
    height: 27,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  heroCopy: {
    gap: spacing.sm,
  },
  eyebrow: {
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  description: {
    maxWidth: 300,
  },
  hostCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  hostAction: {
    borderColor: colors.onPrimary,
    backgroundColor: colors.onPrimary,
  },
  customerCard: {
    gap: spacing.md,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 28,
    backgroundColor: colors.primaryPressed,
    elevation: 5,
  },
  customerEyebrow: {
    fontWeight: "800",
    letterSpacing: 1.15,
  },
  customerTitle: {
    fontSize: 26,
    lineHeight: 32,
  },
  customerMainAction: {
    minHeight: 62,
    borderWidth: 0,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    elevation: 3,
  },
  customerAltAction: {
    borderColor: "#9CC9AC",
    backgroundColor: "#DCEDE4",
  },
  adminCard: {
    gap: spacing.md,
    backgroundColor: colors.primaryMuted,
  },
  footer: {
    alignItems: "center",
  },
  footerText: {
    letterSpacing: 1.1,
  },
});
