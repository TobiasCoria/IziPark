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
      </View>

      <Surface elevated style={styles.hero}>
        <ParkingIllustration />
        <View style={styles.heroCopy}>
          <AppText color="default" variant="display" style={styles.title}>
            Encontrá dónde estacionar.
          </AppText>
          <AppText color="muted" style={styles.description}>
            Tu lugar, más cerca.
          </AppText>
        </View>
      </Surface>

      <Surface elevated style={styles.customerCard}>
        <AppText color="primary" variant="caption" style={styles.customerEyebrow}>
          TU CUENTA IZIPARK
        </AppText>
        <AppText variant="title" style={styles.customerTitle}>
          {loading ? "Preparando tu cuenta…" : "Estacioná con más tranquilidad."}
        </AppText>
        <AppText color="muted" variant="caption">
          Ingresá o creá una cuenta para buscar, guardar y reservar.
        </AppText>
        {!loading ? (
          <>
            {(configured || emailConfigured) ? (
              <Action
                label="Iniciar sesión"
                onPress={() => navigation.navigate("CustomerAccess", { mode: "sign-in" })}
                variant="primary"
                style={styles.customerMainAction}
              />
            ) : null}
            <Action
              label="Crear cuenta"
              onPress={() => navigation.navigate("CustomerAccess", { mode: "sign-up" })}
              variant="secondary"
              style={styles.customerAltAction}
            />
          </>
        ) : null}
      </Surface>

      <Surface style={styles.hostCard}>
        <View style={styles.hostIcon}>
          <AppIcon name="garage" color={colors.onPrimary} size={20} />
        </View>
        <View style={styles.hostCopy}>
          <AppText variant="label">¿Tenés una cochera?</AppText>
          <AppText color="muted" variant="caption">
            Publicala desde tu cuenta y seguí su revisión.
          </AppText>
        </View>
        <Action
          label="Publicar mi cochera"
          onPress={() => navigation.navigate("CustomerAccess", { mode: "sign-up", afterAuthRoute: "HostSetup" })}
          variant="secondary"
          style={styles.hostAction}
        />
      </Surface>

      <View style={styles.footer}>
        <AppText color="muted" variant="caption" style={styles.footerText}>
          UNA CUENTA · MUCHAS FORMAS DE ESTACIONAR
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
    gap: spacing.lg,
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
  hero: {
    overflow: "hidden",
    gap: spacing.md,
    padding: spacing.lg,
    borderColor: colors.resultCardBorder,
    borderRadius: 28,
    backgroundColor: colors.surface,
  },
  illustration: {
    position: "relative",
    height: 96,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryPressed,
  },
  roadVertical: {
    position: "absolute",
    top: -62,
    left: "43%",
    width: 50,
    height: 220,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(220,237,228,0.5)",
    backgroundColor: colors.primary,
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
    borderColor: "rgba(220,237,228,0.5)",
    backgroundColor: colors.primary,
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
    borderColor: colors.onPrimaryMuted,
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
    gap: spacing.xs,
  },
  eyebrow: {
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    fontSize: 25,
    lineHeight: 30,
    letterSpacing: -0.6,
  },
  description: {
    maxWidth: 300,
  },
  hostCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderColor: colors.resultCardBorder,
    backgroundColor: colors.surface,
  },
  hostAction: {
    flexBasis: "100%",
    minHeight: 46,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  hostIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  hostCopy: {
    flex: 1,
    minWidth: 160,
    gap: spacing.xs,
  },
  customerCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderColor: colors.resultCardBorder,
    borderRadius: 24,
    backgroundColor: colors.surface,
    elevation: 2,
  },
  customerEyebrow: {
    fontWeight: "800",
    letterSpacing: 1.15,
    color: colors.primary,
  },
  customerTitle: {
    fontSize: 22,
    lineHeight: 27,
  },
  customerMainAction: {
    minHeight: 54,
    borderWidth: 0,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    elevation: 3,
  },
  customerAltAction: {
    borderColor: colors.border,
    backgroundColor: colors.secondarySurface,
  },
  footer: {
    alignItems: "center",
  },
  footerText: {
    letterSpacing: 1.1,
  },
});
