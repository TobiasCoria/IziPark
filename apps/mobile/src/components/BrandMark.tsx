import { Platform, StyleSheet, View } from "react-native";

import { colors, radii } from "../theme";
import { AppText } from "./AppText";

export function BrandMark() {
  return (
    <View
      accessible
      accessibilityLabel="Símbolo de Izipark"
      accessibilityRole="image"
      style={styles.mark}
    >
      <AppText color="onPrimary" variant="label" style={styles.letter}>
        P
      </AppText>
      <View style={styles.pinTail} />
      <View style={styles.pinDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    position: "relative",
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  letter: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "800",
    fontFamily: Platform.select({ android: "sans-serif-rounded" }),
  },
  pinTail: {
    position: "absolute",
    right: 1,
    bottom: 0,
    width: 7,
    height: 7,
    transform: [{ rotate: "45deg" }],
    backgroundColor: colors.accentStrong,
  },
  pinDot: {
    position: "absolute",
    right: -2,
    bottom: 0,
    width: 12,
    height: 12,
    borderWidth: 2,
    borderColor: colors.background,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
});
