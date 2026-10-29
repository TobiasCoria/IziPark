import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet, View } from "react-native";
import { useEffect, useState } from "react";

import { useAuth } from "../auth/AuthProvider";
import {
  AnimatedPressable,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { AppExperienceProvider } from "./AppExperience";
import { AccountHomeScreen } from "./AccountHomeScreen";
import { CustomerAccessScreen } from "./CustomerAccessScreen";
import { EmailAuthScreen } from "./EmailAuthScreen";
import { HomeScreen } from "./HomeScreen";
import { HostSetupScreen } from "./HostSetupScreen";
import { HostReviewScreen } from "./HostReviewScreen";
import { HostHomeScreen } from "./HostHomeScreen";
import { HostAccountScreen } from "./HostAccountScreen";
import { HostPayoutsScreen } from "./HostPayoutsScreen";
import { ParkingOptionDetailScreen } from "./ParkingOptionDetailScreen";
import { ClientFavoritesScreen } from "./ClientFavoritesScreen";
import { ReportIssueScreen } from "./ReportIssueScreen";
import { PhoneAuthScreen } from "./PhoneAuthScreen";
import { WelcomeScreen } from "./WelcomeScreen";
import type { RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function AppNavigator() {
  return (
    <AppExperienceProvider>
      <AppNavigatorContent />
    </AppExperienceProvider>
  );
}

function AppNavigatorContent() {
  const { loading, session } = useAuth();
  const insets = useSafeAreaInsets();
  const [currentRoute, setCurrentRoute] = useState("Home");
  const [savedRole, setSavedRole] = useState<"customer" | "host" | "admin">(
    "customer",
  );
  const [loadedRoleFor, setLoadedRoleFor] = useState<string | null>(null);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      setSavedRole("customer");
      setLoadedRoleFor(null);
      return;
    }
    let active = true;
    void AsyncStorage.getItem(`izipark:active-role:${userId}`)
      .then((role) => {
        if (!active) return;
        setSavedRole(
          role === "admin" ? "admin" : role === "host" ? "host" : "customer",
        );
        setLoadedRoleFor(userId);
      })
      .catch(() => {
        if (active) setLoadedRoleFor(userId);
      });
    return () => {
      active = false;
    };
  }, [session?.user.id]);

  if (loading || (session && loadedRoleFor !== session.user.id)) {
    return (
      <Screen contentStyle={styles.loading}>
        <BrandMark />
        <AppText color="muted">Preparando tu espacio Izipark…</AppText>
      </Screen>
    );
  }

  const updateCurrentRoute = () => {
    const nextRoute = navigationRef.getCurrentRoute()?.name;
    if (!nextRoute) return;
    setCurrentRoute(nextRoute);
    const role =
      nextRoute === "HostReview"
        ? "admin"
        : nextRoute.startsWith("Host")
          ? "host"
          : ["Welcome", "Home", "AccountHome"].includes(nextRoute)
            ? "customer"
            : null;
    if (role && session?.user.id) {
      setSavedRole(role);
      void AsyncStorage.setItem(`izipark:active-role:${session.user.id}`, role);
    }
  };
  const customerRoutes = [
    "Home",
    "AccountHome",
    "ParkingOptionDetail",
    "ClientFavorites",
    "ReportIssue",
  ];
  const hostRoutes = ["HostHome", "HostSetup", "HostAccount"];
  const hostMode =
    hostRoutes.includes(currentRoute) ||
    currentRoute === "HostReview" ||
    savedRole === "host" ||
    savedRole === "admin";
  const showTabs = hostMode
    ? Boolean(session && hostRoutes.includes(currentRoute))
    : Boolean(session && customerRoutes.includes(currentRoute));
  const selectedTab = hostMode
    ? currentRoute === "HostSetup"
      ? "publications"
      : currentRoute === "HostAccount"
        ? "account"
        : "home"
    : currentRoute === "ClientFavorites" || currentRoute === "ReportIssue"
      ? "help"
      : currentRoute === "AccountHome" || currentRoute === "Welcome"
        ? "account"
        : "explore";

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={updateCurrentRoute}
      onStateChange={updateCurrentRoute}
    >
      <View style={styles.app}>
        <View style={styles.navigator}>
          <Stack.Navigator
            initialRouteName={
              session
                ? savedRole === "admin"
                  ? "HostReview"
                  : savedRole === "host"
                    ? "HostHome"
                    : "Home"
                : "Welcome"
            }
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
              name="Home"
              component={HomeScreen}
              options={{ title: "Izipark", headerShown: false }}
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
              options={{ title: "Detalle de opción" }}
            />
            <Stack.Screen
              name="ClientFavorites"
              component={ClientFavoritesScreen}
              options={{ title: "Mis favoritos" }}
            />
            <Stack.Screen
              name="ReportIssue"
              component={ReportIssueScreen}
              options={{ title: "Reportar un problema" }}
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
          </Stack.Navigator>
        </View>
        {showTabs ? (
          <View
            accessibilityLabel="Navegación principal"
            style={[
              styles.tabBar,
              { paddingBottom: Math.max(insets.bottom, spacing.sm) },
            ]}
          >
            {hostMode ? (
              <>
                <MainTab
                  icon="garage"
                  label="Inicio"
                  selected={selectedTab === "home"}
                  onPress={() => navigationRef.navigate("HostHome")}
                />
                <MainTab
                  icon="list"
                  label="Publicaciones"
                  selected={selectedTab === "publications"}
                  onPress={() => navigationRef.navigate("HostSetup")}
                />
                <MainTab
                  icon="user"
                  label="Mi cuenta"
                  selected={selectedTab === "account"}
                  onPress={() => navigationRef.navigate("HostAccount")}
                />
              </>
            ) : (
              <>
                <MainTab
                  icon="search"
                  label="Explorar"
                  selected={selectedTab === "explore"}
                  onPress={() => navigationRef.navigate("Home")}
                />
                <MainTab
                  icon="info"
                  label="Ayuda"
                  selected={selectedTab === "help"}
                  onPress={() => navigationRef.navigate("ClientFavorites")}
                />
                <MainTab
                  icon="user"
                  label="Mi cuenta"
                  selected={selectedTab === "account"}
                  onPress={() =>
                    navigationRef.navigate(session ? "AccountHome" : "Welcome")
                  }
                />
              </>
            )}
          </View>
        ) : null}
      </View>
    </NavigationContainer>
  );
}

function MainTab({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: "search" | "user" | "garage" | "list" | "info";
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      pressScale={0.96}
      style={({ pressed }) => [
        styles.tabButton,
        selected && styles.tabButtonSelected,
        pressed && styles.tabButtonPressed,
      ]}
    >
      <View
        style={[styles.tabIconBadge, selected && styles.tabIconBadgeSelected]}
      >
        <AppIcon
          name={icon}
          size={18}
          color={selected ? colors.onPrimary : colors.primary}
        />
      </View>
      <AppText
        color="primary"
        variant="caption"
        style={selected ? styles.tabLabelSelected : styles.tabLabel}
      >
        {label}
      </AppText>
    </AnimatedPressable>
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
  tabBar: {
    minHeight: 82,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: 26,
    backgroundColor: colors.surface,
    elevation: 6,
  },
  tabButton: {
    flex: 1,
    minHeight: 64,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 20,
  },
  tabButtonSelected: { backgroundColor: colors.primaryMuted },
  tabButtonPressed: { opacity: 0.84 },
  tabIconBadge: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  tabIconBadgeSelected: { backgroundColor: colors.primary },
  tabLabel: { fontWeight: "500" },
  tabLabelSelected: { fontWeight: "700" },
});
