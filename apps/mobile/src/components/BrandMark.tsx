import { Image, Platform, StyleSheet, View } from "react-native";

import { colors, radii } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export function BrandMark({ intro = false }: { intro?: boolean }) {
  const { darkMode } = useAppExperience();
  return (
    <View
      accessible
      accessibilityLabel="Símbolo de Izipark"
      accessibilityRole="image"
      style={[styles.mark, darkMode && styles.markDark, intro && styles.markIntro]}
    >
      <Image
        accessible={false}
        source={require("../../assets/izipark-adaptive-foreground.png")}
        resizeMode="contain"
        style={styles.symbol}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    position: "relative",
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryPressed,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.17,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
    }),
  },
  markDark: { backgroundColor: darkColors.primary },
  markIntro: {
    backgroundColor: "#3A61B3",
    borderColor: "rgba(231,234,242,0.34)",
    borderWidth: 1,
  },
  symbol: { width: 40, height: 40 },
});
