import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { AppState, Linking } from "react-native";

const THEME_MODE_KEY = "izipark:theme-mode:v1";
const EXPERIENCE_MODE_KEY = "izipark:experience-mode:v1";

export type AccountExperience = "client" | "host";

export interface DeviceLocation {
  latitude: number;
  longitude: number;
}

interface AppExperienceValue {
  destinationChosen: boolean;
  setDestinationChosen: (chosen: boolean) => void;
  hostAccountActive: boolean;
  setHostAccountActive: (active: boolean) => void;
  activeExperience: AccountExperience;
  setActiveExperience: (experience: AccountExperience) => void;
  profileName: string;
  setProfileName: (name: string) => void;
  deviceLocation: DeviceLocation | null;
  deviceLocationMessage: string | null;
  requestDeviceLocation: () => Promise<DeviceLocation | null>;
  setLocationTrackingActive: (active: boolean) => void;
  darkMode: boolean;
  setDarkMode: (enabled: boolean) => void;
}

const AppExperienceContext = createContext<AppExperienceValue | null>(null);

export function AppExperienceProvider({ children }: { children: ReactNode }) {
  const [destinationChosen, setDestinationChosen] = useState(false);
  const [hostAccountActive, setHostAccountActive] = useState(false);
  const [activeExperience, setActiveExperienceState] =
    useState<AccountExperience>("client");
  const experienceSelectionMadeRef = useRef(false);
  const [profileName, setProfileName] = useState("");
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocation | null>(
    null,
  );
  const [deviceLocationMessage, setDeviceLocationMessage] = useState<
    string | null
  >(null);
  const [locationTrackingEnabled, setLocationTrackingEnabled] = useState(false);
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState === "active",
  );
  const [locationPermissionGranted, setLocationPermissionGranted] =
    useState(false);
  const [darkMode, setDarkModeState] = useState(false);

  const requestDeviceLocation = useCallback(async (): Promise<DeviceLocation | null> => {
    setDeviceLocationMessage("Buscando ubicación del dispositivo…");
    try {
      // Keep the last valid point visible while asking Android for a fresh fix.
      // The emulator can take a moment to publish a newly applied mock point.
      if (!(await Location.hasServicesEnabledAsync())) {
        setLocationPermissionGranted(false);
        setDeviceLocationMessage("La ubicación del dispositivo está apagada.");
        return null;
      }
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationPermissionGranted(false);
        if (!permission.canAskAgain) {
          await Linking.openSettings();
          setDeviceLocationMessage(
            "Activá Ubicación en los permisos de Izipark y volvé a intentar.",
          );
          return null;
        }
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (permission.status !== "granted") {
        setLocationPermissionGranted(false);
        setDeviceLocationMessage(
          "Izipark no tiene permiso para acceder a tu ubicación.",
        );
        return null;
      }
      setLocationPermissionGranted(true);
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const position = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("LOCATION_TIMEOUT")),
            12_000,
          );
        }),
      ]).finally(() => {
        if (timeout) clearTimeout(timeout);
      });
      const currentLocation = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setDeviceLocation(currentLocation);
      setDeviceLocationMessage(null);
      return currentLocation;
    } catch (error) {
      setDeviceLocationMessage(
        error instanceof Error && error.message === "LOCATION_TIMEOUT"
          ? "Android no envió coordenadas. En el emulador abrí ⋮ → Location y aplicá un punto de Rosario."
          : "Android no pudo obtener una posición. Revisá que Ubicación esté activa y volvé a intentar.",
      );
      return null;
    }
  }, []);

  const setLocationTrackingActive = useCallback((active: boolean) => {
    setLocationTrackingEnabled(active);
  }, []);

  useEffect(() => {
    if (
      !locationTrackingEnabled ||
      !appIsActive ||
      !locationPermissionGranted
    ) {
      return;
    }
    let active = true;
    let subscription: Location.LocationSubscription | null = null;
    void Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 2_000,
        distanceInterval: 1,
      },
      (position) => {
        if (!active) return;
        setDeviceLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setDeviceLocationMessage(null);
      },
    )
      .then((nextSubscription) => {
        if (active) subscription = nextSubscription;
        else nextSubscription.remove();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [appIsActive, locationPermissionGranted, locationTrackingEnabled]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const nextIsActive = state === "active";
      setAppIsActive(nextIsActive);
      if (nextIsActive && locationTrackingEnabled) {
        void requestDeviceLocation();
      }
    });
    return () => subscription.remove();
  }, [locationTrackingEnabled, requestDeviceLocation]);

  const setDarkMode = useCallback((enabled: boolean) => {
    setDarkModeState(enabled);
    void AsyncStorage.setItem(THEME_MODE_KEY, enabled ? "dark" : "light").catch(
      () => undefined,
    );
  }, []);

  const setActiveExperience = useCallback((experience: AccountExperience) => {
    experienceSelectionMadeRef.current = true;
    setActiveExperienceState(experience);
    void AsyncStorage.setItem(EXPERIENCE_MODE_KEY, experience).catch(
      () => undefined,
    );
  }, []);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(THEME_MODE_KEY)
      .then((mode) => {
        if (active) setDarkModeState(mode === "dark");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(EXPERIENCE_MODE_KEY)
      .then((experience) => {
        if (
          active &&
          !experienceSelectionMadeRef.current &&
          (experience === "client" || experience === "host")
        ) {
          setActiveExperienceState(experience);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const initializeLocation = async () => {
      const askedKey = "izipark:location-permission-requested:v1";
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        const alreadyAsked = await AsyncStorage.getItem(askedKey);
        if (permission.status !== "granted" && alreadyAsked !== "yes") {
          await AsyncStorage.setItem(askedKey, "yes");
          await requestDeviceLocation();
          return;
        }
        if (permission.status === "granted") await requestDeviceLocation();
      } catch {
        // Location is optional; manual destination search remains available.
      }
    };
    void initializeLocation();
  }, [requestDeviceLocation]);

  const value = useMemo(
    () => ({
      destinationChosen,
      setDestinationChosen,
      hostAccountActive,
      setHostAccountActive,
      activeExperience,
      setActiveExperience,
      profileName,
      setProfileName,
      deviceLocation,
      deviceLocationMessage,
      requestDeviceLocation,
      setLocationTrackingActive,
      darkMode,
      setDarkMode,
    }),
    [
      destinationChosen,
      hostAccountActive,
      activeExperience,
      setActiveExperience,
      profileName,
      deviceLocation,
      deviceLocationMessage,
      requestDeviceLocation,
      setLocationTrackingActive,
      darkMode,
      setDarkMode,
    ],
  );

  return (
    <AppExperienceContext.Provider value={value}>
      {children}
    </AppExperienceContext.Provider>
  );
}

export function useAppExperience() {
  const context = useContext(AppExperienceContext);
  if (!context) {
    throw new Error(
      "useAppExperience debe usarse dentro de AppExperienceProvider.",
    );
  }
  return context;
}
