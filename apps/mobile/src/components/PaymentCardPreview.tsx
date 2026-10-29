import { StyleSheet, View } from "react-native";

import { AppText } from "./AppText";
import { colors, radii, spacing } from "../theme";

export interface PaymentCardPreviewProps {
  alias?: string;
  brand: string;
  cardholder: string;
  number: string;
  lastFour?: string;
  expiration: string;
  securityCode?: string;
  side?: "front" | "back";
}

export function PaymentCardPreview({
  alias = "IZIPARK",
  brand,
  cardholder,
  number,
  lastFour,
  expiration,
  securityCode = "",
  side = "front",
}: PaymentCardPreviewProps) {
  return (
    <View
      accessibilityLabel={`Vista previa de tarjeta ${brand}`}
      style={styles.card}
    >
      {side === "front" ? (
        <>
          <View style={styles.topRow}>
            <View style={styles.chip}>
              <View style={styles.chipLineVertical} />
              <View style={styles.chipLineHorizontal} />
              <View style={styles.chipLineMiddle} />
            </View>
            <CardBrandMark brand={brand} />
          </View>
          <AppText style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
            {formatPreviewNumber(number, lastFour)}
          </AppText>
          <View style={styles.bottomRow}>
            <View style={styles.cardholderBlock}>
              <AppText style={styles.label}>TITULAR</AppText>
              <AppText style={styles.cardholder} numberOfLines={1}>
                {cardholder.trim() || "NOMBRE DEL TITULAR"}
              </AppText>
            </View>
            <View style={styles.expirationBlock}>
              <AppText style={styles.label}>VENCE</AppText>
              <AppText style={styles.expiration}>
                {expiration || "MM/AA"}
              </AppText>
            </View>
          </View>
          <AppText style={styles.alias} numberOfLines={1}>
            {alias.trim() || "MI TARJETA"}
          </AppText>
        </>
      ) : (
        <>
          <View style={styles.magneticStripe} />
          <View style={styles.signatureRow}>
            <View style={styles.signature}>
              <AppText style={styles.signatureText} numberOfLines={1}>
                {cardholder.trim() || "FIRMA"}
              </AppText>
            </View>
            <View style={styles.securityCodeBlock}>
              <AppText style={styles.label}>CVV</AppText>
              <AppText style={styles.securityCode}>
                {securityCode || "•••"}
              </AppText>
            </View>
          </View>
          <View style={styles.backBrand}>
            <CardBrandMark brand={brand} />
          </View>
        </>
      )}
    </View>
  );
}

function CardBrandMark({ brand }: { brand: string }) {
  const normalized = brand.toLowerCase();
  if (normalized.includes("mastercard")) {
    return (
      <View style={styles.mastercardMark} accessibilityLabel="Mastercard">
        <View style={[styles.mastercardCircle, styles.mastercardRed]} />
        <View style={[styles.mastercardCircle, styles.mastercardGold]} />
      </View>
    );
  }

  return (
    <AppText
      style={[
        styles.brandWord,
        normalized.includes("visa") && styles.visaWord,
        normalized.includes("tarjeta") && styles.genericBrandWord,
      ]}
    >
      {normalized.includes("visa")
        ? "VISA"
        : normalized.includes("american")
          ? "AMEX"
          : normalized.includes("tarjeta")
            ? "DEMO"
            : brand.toUpperCase()}
    </AppText>
  );
}

function formatPreviewNumber(value: string, lastFour?: string) {
  if (!value && lastFour) return `•••• •••• •••• ${lastFour}`;
  const digits = value.replace(/\D/g, "");
  const groups = digits.match(/.{1,4}/g) ?? [];
  const formatted = groups.join(" ");
  if (digits.length >= 16) return formatted;
  const remainingGroups = Math.max(0, 4 - groups.length);
  return [formatted, ...Array.from({ length: remainingGroups }, () => "••••")]
    .filter(Boolean)
    .join(" ");
}

const styles = StyleSheet.create({
  card: {
    minHeight: 204,
    justifyContent: "space-between",
    overflow: "hidden",
    padding: spacing.lg,
    borderRadius: 22,
    backgroundColor: colors.primaryPressed,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  chip: {
    width: 38,
    height: 29,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E7C879",
    borderRadius: 7,
    backgroundColor: "#C8AD66",
  },
  chipLineVertical: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 12,
    width: 1,
    backgroundColor: "#8A7443",
  },
  chipLineHorizontal: {
    position: "absolute",
    top: 9,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "#8A7443",
  },
  chipLineMiddle: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 12,
    width: 1,
    backgroundColor: "#8A7443",
  },
  brandWord: {
    color: colors.onPrimary,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "900",
    letterSpacing: 1,
  },
  visaWord: { fontStyle: "italic", letterSpacing: 0 },
  genericBrandWord: { fontSize: 15, letterSpacing: 1.5 },
  mastercardMark: { width: 62, height: 34, flexDirection: "row" },
  mastercardCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.65)",
  },
  mastercardRed: { backgroundColor: "#E84B43" },
  mastercardGold: { marginLeft: -9, backgroundColor: "#F4B942", opacity: 0.95 },
  number: {
    color: colors.onPrimary,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: 1.6,
    fontWeight: "600",
  },
  bottomRow: {
    flexDirection: "row",
    gap: spacing.lg,
    paddingRight: spacing.sm,
  },
  cardholderBlock: { flex: 1, minWidth: 0, gap: 4 },
  expirationBlock: { gap: 4 },
  label: {
    color: "#D4E5DA",
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  cardholder: {
    color: colors.onPrimary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  expiration: { color: colors.onPrimary, fontSize: 13, fontWeight: "700" },
  alias: {
    position: "absolute",
    left: spacing.lg,
    bottom: spacing.sm,
    color: "rgba(255,255,255,0.54)",
    fontSize: 9,
    letterSpacing: 1.5,
  },
  magneticStripe: {
    height: 42,
    marginHorizontal: -spacing.lg,
    marginTop: spacing.md,
    backgroundColor: "#14281D",
  },
  signatureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  signature: {
    flex: 1,
    height: 36,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    backgroundColor: "#E8E9D7",
    borderRadius: 4,
  },
  signatureText: { color: colors.text, fontSize: 12, fontStyle: "italic" },
  securityCodeBlock: {
    minWidth: 50,
    alignItems: "center",
    gap: 3,
    paddingHorizontal: spacing.sm,
  },
  securityCode: { color: colors.onPrimary, fontSize: 15, fontWeight: "700" },
  backBrand: { alignSelf: "flex-end", marginTop: spacing.sm },
});
