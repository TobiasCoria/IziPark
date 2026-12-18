import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "../auth/AuthProvider";
import {
  AppText,
  BrandMark,
  Screen,
  useReducedMotion,
} from "../components";
import { colors, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { AppExperienceProvider } from "./AppExperience";
import { useAppExperience } from "./AppExperience";
import { AccountHomeScreen } from "./AccountHomeScreen";
import { MovementsScreen } from "./MovementsScreen";
import { CustomerAccessScreen } from "./CustomerAccessScreen";
import { EmailAuthScreen } from "./EmailAuthScreen";
import { HomeScreen } from "./HomeScreen";
import { MainMenuScreen } from "./MainMenuScreen";
import { CopilotScreen } from "./CopilotScreen";
import { HostSetupScreen } from "./HostSetupScreen";
import { HostReviewScreen } from "./HostReviewScreen";
import { HostHomeScreen } from "./HostHomeScreen";
import { HostAccountScreen } from "./HostAccountScreen";
import { HostPayoutsScreen } from "./HostPayoutsScreen";
import { WalletScreen } from "./WalletScreen";
import { isDemoHostAccountActive } from "./demoHostAccess";
import { ParkingOptionDetailScreen } from "./ParkingOptionDetailScreen";
import { ClientFavoritesScreen } from "./ClientFavoritesScreen";
import { ReportIssueScreen } from "./ReportIssueScreen";
import { PhoneAuthScreen } from "./PhoneAuthScreen";
import { WelcomeScreen } from "./WelcomeScreen";
import type { RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  return (
    <AppExperienceProvider>
      <AppNavigatorContent />
    </AppExperienceProvider>
  );
}

function AppNavigatorContent() {
  const { loading, session } = useAuth();
  const [introVisible, setIntroVisible] = useState(true);
  const introMotion = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReducedMotion();
  const {
    setHostAccountActive,
    setActiveExperience,
    darkMode,
  } = useAppExperience();
  const palette = darkMode ? darkColors : colors;
  useEffect(() => {
    const timer = setTimeout(() => setIntroVisible(false), 1450);
    if (reduceMotion) introMotion.setValue(1);
    else {
      Animated.timing(introMotion, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
    return () => clearTimeout(timer);
  }, [introMotion, reduceMotion]);
  useEffect(() => {
    if (loading) return;
    const userId = session?.user.id;
    if (!userId) {
      setHostAccountActive(false);
      setActiveExperience("client");
      return;
    }
    let active = true;
    void isDemoHostAccountActive(userId)
      .then((isActive) => {
        if (active) {
          setHostAccountActive(isActive);
          if (!isActive) setActiveExperience("client");
        }
      })
      .catch(() => {
        if (active) {
          setHostAccountActive(false);
          setActiveExperience("client");
        }
      });
    return () => {
      active = false;
    };
  }, [loading, session?.user.id, setHostAccountActive, setActiveExperience]);
  if (introVisible) {
    return (
      <Screen contentStyle={styles.introScreen}>
        <Animated.View
          style={[
            styles.introBrand,
            {
              opacity: introMotion.interpolate({
                inputRange: [0, 1],
                outputRange: [0.35, 1],
              }),
              transform: [
                {
                  scale: introMotion.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.92, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.introBrandMark}>
            <BrandMark intro />
          </View>
          <AppText variant="display" style={styles.introWordmark}>
            IZIPARK
          </AppText>
        </Animated.View>
        <View style={styles.introRoute}>
          <View style={styles.introRouteDot} />
          <View style={styles.introRouteLine} />
          <View style={[styles.introRouteDot, styles.introRouteDotGold]} />
        </View>
        <AppText variant="caption" style={styles.introTagline}>
          Encontrá dónde estacionar.
        </AppText>
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen contentStyle={styles.loading}>
        <BrandMark />
        <AppText color="muted">Preparando tu espacio Izipark…</AppText>
      </Screen>
    );
  }

  return (
    <NavigationContainer>
      <View style={[styles.app, { backgroundColor: palette.background }]}>
        <View style={styles.navigator}>
          <Stack.Navigator
            initialRouteName={session ? "Home" : "Welcome"}
            screenOptions={{
              animation: "slide_from_right",
              contentStyle: { backgroundColor: palette.background },
              headerStyle: { backgroundColor: palette.surface },
              headerTintColor: darkMode
                ? darkColors.primaryText
                : colors.primary,
              headerTitleStyle: {
                color: palette.text,
                fontWeight: "700",
                letterSpacing: 0.2,
              },
              headerShadowVisible: false,
              statusBarStyle: darkMode ? "light" : "dark",
            }}
          >
            <Stack.Screen
              name="Welcome"
              component={WelcomeScreen}
              options={{ title: "Izipark", headerShown: false }}
            />
            <Stack.Screen
              name="CustomerAccess"
              component={CustomerAccessScreen}
              options={{ title: "Acceso de cliente", headerShown: false }}
            />
            <Stack.Screen
              name="AccountHome"
              component={AccountHomeScreen}
              options={{ title: "Mi cuenta Izipark", headerShown: false }}
            />
            <Stack.Screen
              name="Movements"
              component={MovementsScreen}
              options={{ title: "Movimientos", headerShown: false }}
            />
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{
                title: "Izipark",
                headerShown: false,
                statusBarTranslucent: true,
                statusBarStyle: darkMode ? "light" : "dark",
                navigationBarTranslucent: true,
                navigationBarColor: "transparent",
              }}
            />
            <Stack.Screen
              name="MainMenu"
              component={MainMenuScreen}
              options={{ title: "Accesos", headerShown: false }}
            />
            <Stack.Screen
              name="Copilot"
              component={CopilotScreen}
              options={{ title: "Copilot Izipark", headerShown: false }}
            />
            <Stack.Screen
              name="PhoneAuth"
              component={PhoneAuthScreen}
              options={{ title: "Cuenta Izipark", headerShown: false }}
            />
            <Stack.Screen
              name="EmailAuth"
              component={EmailAuthScreen}
              options={{ title: "Cuenta Izipark", headerShown: false }}
            />
            <Stack.Screen
              name="ParkingOptionDetail"
              component={ParkingOptionDetailScreen}
              options={{
                title: "Detalle de opción",
                headerStyle: { backgroundColor: palette.surface },
                headerTintColor: darkMode
                  ? darkColors.primaryText
                  : colors.primary,
                headerTitleStyle: { color: palette.text, fontWeight: "700" },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: palette.background },
              }}
            />
            <Stack.Screen
              name="ClientFavorites"
              component={ClientFavoritesScreen}
              options={{
                title: "Mis favoritos",
                headerStyle: { backgroundColor: palette.surface },
                headerTintColor: darkMode
                  ? darkColors.primaryText
                  : colors.primary,
                headerTitleStyle: { color: palette.text, fontWeight: "700" },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: palette.background },
              }}
            />
            <Stack.Screen
              name="ReportIssue"
              component={ReportIssueScreen}
              options={{
                title: "Reportar un problema",
                headerStyle: { backgroundColor: palette.surface },
                headerTintColor: darkMode
                  ? darkColors.primaryText
                  : colors.primary,
                headerTitleStyle: { color: palette.text, fontWeight: "700" },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: palette.background },
              }}
            />
            <Stack.Screen
              name="HostSetup"
              component={HostSetupScreen}
              options={{ title: "Publicar mi cochera", headerShown: false }}
            />
            <Stack.Screen
              name="HostReview"
              component={HostReviewScreen}
              options={{ title: "Revisión de prueba", headerShown: false }}
            />
            <Stack.Screen
              name="HostHome"
              component={HostHomeScreen}
              options={{ title: "Inicio anfitrión", headerShown: false }}
            />
            <Stack.Screen
              name="HostAccount"
              component={HostAccountScreen}
              options={{ title: "Mi cuenta anfitrión", headerShown: false }}
            />
            <Stack.Screen
              name="HostPayouts"
              component={HostPayoutsScreen}
              options={{ title: "Cobros y retiros", headerShown: false }}
            />
            <Stack.Screen
              name="Wallet"
              component={WalletScreen}
              options={{ title: "Mi saldo", headerShown: false }}
            />
          </Stack.Navigator>
        </View>
      </View>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  navigator: { flex: 1 },
  loading: {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: spacing.lg,
  },
  introScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
    backgroundColor: "#080817",
  },
  introBrand: {
    alignItems: "center",
    gap: spacing.md,
  },
  introBrandMark: {
    padding: 4,
    borderRadius: 18,
    backgroundColor: "#E7EAF2",
  },
  introWordmark: {
    color: "#E7EAF2",
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: 2.2,
  },
  introRoute: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: 76,
    gap: 5,
    marginTop: spacing.sm,
  },
  introRouteDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#4FA3FF",
  },
  introRouteDotGold: { backgroundColor: "#E5C56C" },
  introRouteLine: {
    flex: 1,
    height: 2,
    borderRadius: 2,
    backgroundColor: "#4FA3FF",
  },
  introTagline: { color: "#B8BED0", letterSpacing: 0.3 },
});
