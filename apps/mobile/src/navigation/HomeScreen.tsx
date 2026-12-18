import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import type {
  DemoStaySummary,
  MapsDestinationParkingInsightResponse,
  MapsPlaceSuggestion,
} from "@izipark/contracts";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AnimatedPressable,
  AppIcon,
  AppText,
  Entrance,
  Screen,
  StatePanel,
  Surface,
  useReducedMotion,
} from "../components";
import { destinations, parkingOptions } from "../home/fixtures";
import type { Destination, ParkingOption } from "../home/fixtures";
import { ParkingResultCard } from "../home/ParkingResultCard";
import { ParkingResultsMap } from "../home/ParkingResultsMap";
import type { MapRouteInfo } from "../home/ParkingResultsMap";
import {
  autocompleteMapsPlace,
  createMapsSessionToken,
  getMapsDestinationParkingInsight,
  findNearbyParking,
  resolveMapsPlace,
  toNearbyParkingOption,
} from "../home/mapsSearch";
import {
  normalizeDestinationQuery,
  searchParking,
  suggestDestinations,
} from "../home/search";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import type { DemoHostSpot } from "./demoHostSpots";
import { loadDemoHostSpots } from "./demoHostSpots";
import { loadApprovedHostCatalog, toParkingOption } from "./hostSpotCatalog";
import { loadClientFavoriteIds, saveClientFavoriteIds } from "./clientFeedback";
import { loadParkingRatingSummary } from "./parkingRatings";
import { useAppExperience } from "./AppExperience";
import type { RootStackScreenProps } from "./types";
import { WeatherGlyph, WhereToCard } from "./WhereToCard";
import type { DestinationPickerSuggestion } from "./WhereToCard";
import type { WeatherSummary } from "./WhereToCard";
import {
  COPILOT_SPEECH_VOICE_KEY,
  COPILOT_SPEECH_VOLUME,
  getAndroidSpanishVoices,
  getDefaultAndroidSpanishVoice,
} from "./speechPreferences";

type ResultsFilter = "all" | "private" | "informational";
type ParkingSortPreference = "default" | "short_walk";
const PARKING_SORT_PREFERENCE_KEY = "izipark:parking-sort-preference:v1";
type ParkingInsightUiState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "result"; response: MapsDestinationParkingInsightResponse };
const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(
  /\/$/,
  "",
);

export function HomeScreen({
  navigation,
  route,
}: RootStackScreenProps<"Home">) {
  const { session } = useAuth();
  const {
    setDestinationChosen,
    deviceLocation,
    requestDeviceLocation,
    setLocationTrackingActive,
    darkMode,
    hostAccountActive,
    activeExperience,
  } = useAppExperience();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const weatherGeocodeLatitude = deviceLocation
    ? Math.round(deviceLocation.latitude * 1_000) / 1_000
    : null;
  const weatherGeocodeLongitude = deviceLocation
    ? Math.round(deviceLocation.longitude * 1_000) / 1_000
    : null;
  const [weatherSummary, setWeatherSummary] = useState<WeatherSummary>({
    temperature: null,
    isDay: true,
    label: "Actualizando clima…",
    alert: null,
  });
  const [weatherLocationLabel, setWeatherLocationLabel] = useState("Ubicación actual");
  const [mapRouteInfo, setMapRouteInfo] = useState<MapRouteInfo | null>(null);
  const [navigationActive, setNavigationActive] = useState(false);
  const announcedArrivalRef = useRef<string | null>(null);
  const announcedNavigationBriefRef = useRef<string | null>(null);
  const copilotAutoSelectedGarageRef = useRef(false);
  const preferredCopilotVoiceRef = useRef<string | undefined>(undefined);
  const resultsForSpeechRef = useRef<readonly ParkingOption[]>([]);
  const weatherForSpeechRef = useRef(weatherSummary);
  const weatherLocationForSpeechRef = useRef(weatherLocationLabel);
  weatherForSpeechRef.current = weatherSummary;
  weatherLocationForSpeechRef.current = weatherLocationLabel;

  useEffect(() => {
    let active = true;
    void getAndroidSpanishVoices()
      .then(async (voices) => {
        const savedVoiceId = await AsyncStorage.getItem(COPILOT_SPEECH_VOICE_KEY);
        if (!active) return;
        preferredCopilotVoiceRef.current =
          voices.find((voice) => voice.identifier === savedVoiceId)?.identifier ??
          getDefaultAndroidSpanishVoice(voices)?.identifier;
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (weatherGeocodeLatitude === null || weatherGeocodeLongitude === null) {
      setWeatherLocationLabel("Ubicación actual");
      return;
    }
    let active = true;
    setWeatherLocationLabel("Buscando ubicación…");
    void Location.reverseGeocodeAsync({
      latitude: weatherGeocodeLatitude,
      longitude: weatherGeocodeLongitude,
    })
      .then(([address]) => {
        if (!active) return;
        const district = address?.district?.trim();
        const city = address?.city?.trim() || address?.subregion?.trim();
        setWeatherLocationLabel(
          district && city && district.toLocaleLowerCase() !== city.toLocaleLowerCase()
            ? `${district} · ${city}`
            : district || city || address?.region?.trim() || "Ubicación actual",
        );
      })
      .catch(() => {
        if (active) setWeatherLocationLabel("Ubicación actual");
      });
    return () => {
      active = false;
    };
  }, [weatherGeocodeLatitude, weatherGeocodeLongitude]);
  const trafficDelaySeconds = mapRouteInfo?.trafficDelaySeconds ?? null;
  const staticRouteSeconds = mapRouteInfo?.staticDurationSeconds ?? null;
  const showTrafficAdvisory =
    mapRouteInfo?.status === "ready" &&
    trafficDelaySeconds !== null &&
    staticRouteSeconds !== null &&
    trafficDelaySeconds >= Math.max(120, staticRouteSeconds * 0.2);
  const trafficDelayLabel =
    trafficDelaySeconds === null
      ? null
      : trafficDelaySeconds >= 60
        ? `${Math.round(trafficDelaySeconds / 60)} min`
        : `${Math.round(trafficDelaySeconds)} s`;
  const handleRouteInfoChange = useCallback((info: MapRouteInfo | null) => {
    setMapRouteInfo(info);
    if (
      info?.status === "ready" &&
      info.isNavigating &&
      info.destinationId &&
      announcedNavigationBriefRef.current !== info.destinationId
    ) {
      const option = resultsForSpeechRef.current.find(
        (candidate) => candidate.id === info.destinationId,
      );
      if (copilotAutoSelectedGarageRef.current && !option) return;
      announcedNavigationBriefRef.current = info.destinationId;
      const message = buildCopilotNavigationBrief(
        info,
        option,
        resultsForSpeechRef.current,
        weatherForSpeechRef.current,
        weatherLocationForSpeechRef.current,
        copilotAutoSelectedGarageRef.current,
      );
      void (async () => {
        try {
          await Speech.stop();
        } catch {
          // Continue with the route briefing when nothing was speaking.
        }
        Speech.speak(message, {
          language: "es-AR",
          rate: 0.92,
          pitch: 1,
          volume: COPILOT_SPEECH_VOLUME,
          ...(preferredCopilotVoiceRef.current
            ? { voice: preferredCopilotVoiceRef.current }
            : {}),
        });
      })();
    }
    if (!info?.destinationId || !info.arrived) return;
    if (announcedArrivalRef.current === info.destinationId) return;
    announcedArrivalRef.current = info.destinationId;
    void (async () => {
      try {
        await Speech.stop();
      } catch {
        // Prioritize the arrival notice if no utterance was active.
      }
      Speech.speak(
        `Llegaste a tu destino, ${info.destinationName ?? "el lugar elegido"}.`,
        {
          language: "es-AR",
          rate: 0.95,
          pitch: 1,
          volume: COPILOT_SPEECH_VOLUME,
          ...(preferredCopilotVoiceRef.current
            ? { voice: preferredCopilotVoiceRef.current }
            : {}),
        },
      );
    })();
  }, []);
  const handleNavigationActiveChange = useCallback((active: boolean) => {
    setNavigationActive(active);
    if (active) {
      announcedArrivalRef.current = null;
      announcedNavigationBriefRef.current = null;
      copilotAutoSelectedGarageRef.current = false;
      void Speech.stop();
    } else {
      copilotAutoSelectedGarageRef.current = false;
    }
  }, []);
  const handleWeatherUpdate = useCallback((summary: WeatherSummary) => {
    setWeatherSummary(summary);
  }, []);
  const isHostExperience = hostAccountActive && activeExperience === "host";

  useFocusEffect(
    useCallback(() => {
      setLocationTrackingActive(true);
      void Location.getForegroundPermissionsAsync()
        .then((permission) => {
          if (permission.status === "granted") {
            void requestDeviceLocation();
          }
        })
        .catch(() => undefined);
      return () => setLocationTrackingActive(false);
    }, [requestDeviceLocation, setLocationTrackingActive]),
  );
  const [query, setQuery] = useState("");
  const [voiceState, setVoiceState] = useState<"idle" | "starting" | "listening">("idle");
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [mapVoiceCommand, setMapVoiceCommand] = useState<{ id: number; action: "recenter" | "zoom_in" | "zoom_out" } | null>(null);
  const voiceCommandIdRef = useRef(0);
  const voiceActiveRef = useRef(false);
  const voiceHandledRef = useRef(false);
  const voiceHandlerRef = useRef<(transcript: string) => void>(() => undefined);
  const [mapsSuggestions, setMapsSuggestions] = useState<MapsPlaceSuggestion[]>(
    [],
  );
  const [mapsSuggestionsLoading, setMapsSuggestionsLoading] = useState(false);
  const [mapsSearchMessage, setMapsSearchMessage] = useState<string | null>(
    null,
  );
  const [placesSearchLoading, setPlacesSearchLoading] = useState(false);
  const [placesDestination, setPlacesDestination] =
    useState<Destination | null>(null);
  const [parkingInsightState, setParkingInsightState] =
    useState<ParkingInsightUiState>({ kind: "idle" });
  const mapsSessionTokenRef = useRef<string | null>(null);
  const autocompleteAbortRef = useRef<AbortController | null>(null);
  const nearbySearchAbortRef = useRef<AbortController | null>(null);
  const parkingInsightAbortRef = useRef<AbortController | null>(null);
  const placeResolveAbortRef = useRef<AbortController | null>(null);
  const autocompleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const autocompleteRequestVersionRef = useRef(0);
  const placesSearchVersionRef = useRef(0);
  const mapPlaceRequestVersionRef = useRef(0);
  const skipNextAutocompleteRef = useRef(false);

  useFocusEffect(
    useCallback(() => () => {
      voiceActiveRef.current = false;
      setVoiceState("idle");
      try { ExpoSpeechRecognitionModule.abort(); } catch { /* no active session */ }
      if (autocompleteTimerRef.current) {
        clearTimeout(autocompleteTimerRef.current);
        autocompleteTimerRef.current = null;
      }
      autocompleteAbortRef.current?.abort();
      nearbySearchAbortRef.current?.abort();
      parkingInsightAbortRef.current?.abort();
      placeResolveAbortRef.current?.abort();
    }, []),
  );

  useSpeechRecognitionEvent("start", () => {
    if (!voiceActiveRef.current) return;
    voiceHandledRef.current = false;
    setVoiceState("listening");
    setVoiceStatus("Te escucho… decime un destino o qué querés hacer en el mapa.");
  });
  useSpeechRecognitionEvent("result", (event) => {
    if (!voiceActiveRef.current || voiceHandledRef.current) return;
    const transcript = event.results[0]?.transcript?.trim() ?? "";
    if (!transcript) return;
    if (!event.isFinal) return;
    voiceHandledRef.current = true;
    voiceActiveRef.current = false;
    setVoiceState("idle");
    setVoiceStatus(`Entendido: ${transcript}`);
    voiceHandlerRef.current(transcript);
    try { ExpoSpeechRecognitionModule.stop(); } catch { /* already ended */ }
  });
  useSpeechRecognitionEvent("end", () => {
    if (!voiceActiveRef.current || voiceHandledRef.current) return;
    voiceActiveRef.current = false;
    setVoiceState("idle");
    setVoiceStatus("No llegué a oírte. Tocá el micrófono e intentá de nuevo.");
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (!voiceActiveRef.current && event.error === "aborted") return;
    voiceActiveRef.current = false;
    setVoiceState("idle");
    if (event.error === "not-allowed" || event.error === "service-not-allowed")
      setVoiceStatus("Habilitá el micrófono y el reconocimiento de voz para usar esta función.");
    else if (event.error === "no-speech" || event.error === "speech-timeout")
      setVoiceStatus("No llegué a oírte. Tocá el micrófono e intentá de nuevo.");
    else if (event.error !== "aborted")
      setVoiceStatus("No pude iniciar la escucha. Probá otra vez.");
  });
  const [searchedQuery, setSearchedQuery] = useState("");
  const [results, setResults] = useState<readonly ParkingOption[]>([]);
  resultsForSpeechRef.current = results;
  const [hasSearched, setHasSearched] = useState(false);
  const [resultsFilter, setResultsFilter] = useState<ResultsFilter>("all");
  const [parkingSortPreference, setParkingSortPreference] =
    useState<ParkingSortPreference>("default");
  const [focusedOptionId, setFocusedOptionId] = useState<string | null>(null);
  const [approvedHostSpots, setApprovedHostSpots] = useState<DemoHostSpot[]>(
    [],
  );
  const [approvedCatalogOptions, setApprovedCatalogOptions] = useState<
    ParkingOption[]
  >([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [ratingSummaries, setRatingSummaries] = useState<
    Record<string, { average?: number; count: number }>
  >({});
  const ratingRequestsRef = useRef(new Set<string>());
  const [currentStay, setCurrentStay] = useState<DemoStaySummary | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [resultsDrawerOpen, setResultsDrawerOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(PARKING_SORT_PREFERENCE_KEY)
      .then((value) => {
        if (!active) return;
        if (value === "short_walk") {
          setParkingSortPreference(value);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const optionId = route.params?.navigateToOptionId;
    if (!optionId) return;
    copilotAutoSelectedGarageRef.current = false;
    setFocusedOptionId(optionId);
    setResultsDrawerOpen(false);
    setSheetExpanded(false);
    setResultsFilter("all");
    setNavigationActive(route.params?.startNavigation === true);
    void requestDeviceLocation();
    navigation.setParams({
      navigateToOptionId: undefined,
      startNavigation: undefined,
    });
  }, [
    navigation,
    requestDeviceLocation,
    route.params?.navigateToOptionId,
    route.params?.startNavigation,
  ]);
  const drawerProgress = useRef(new Animated.Value(0)).current;
  const resultsDrawerWidth = Math.min(
    400,
    Dimensions.get("window").width * 0.88,
  );
  useEffect(() => {
    if (reduceMotion) {
      drawerProgress.setValue(resultsDrawerOpen ? 1 : 0);
      return;
    }
    const animation = Animated.spring(drawerProgress, {
      toValue: resultsDrawerOpen ? 1 : 0,
      damping: 24,
      stiffness: 220,
      mass: 0.85,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [drawerProgress, reduceMotion, resultsDrawerOpen]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([loadDemoHostSpots(), loadApprovedHostCatalog()]).then(
        ([spots, catalog]) => {
          if (!active) return;
          setApprovedHostSpots(
            spots.filter(
              (spot) =>
                spot.status === "approved" && spot.storage !== "supabase",
            ),
          );
          setApprovedCatalogOptions(catalog);
        },
      );
      return () => {
        active = false;
      };
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const pending = results.filter(
        (option) =>
          option.dataSource !== "google_places" &&
          !option.osmElement &&
          !ratingSummaries[option.id] &&
          !ratingRequestsRef.current.has(option.id),
      );
      pending.forEach((option) => ratingRequestsRef.current.add(option.id));
      if (pending.length === 0) return () => { active = false; };
      void Promise.all(
        pending.map(
          async (option) =>
            [option.id, await loadParkingRatingSummary(option.id)] as const,
        ),
      ).then((entries) => {
        entries.forEach(([id]) => ratingRequestsRef.current.delete(id));
        if (!active) return;
        const next = Object.fromEntries(
          entries.flatMap(([id, summary]) =>
            summary
              ? [[id, { average: summary.average ?? undefined, count: summary.count }]]
              : [],
          ),
        );
        if (Object.keys(next).length > 0) {
          setRatingSummaries((current) => ({ ...current, ...next }));
        }
      });
      return () => {
        active = false;
      };
    }, [ratingSummaries, results]),
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const userId = session?.user.id;
      if (!userId) {
        setFavoriteIds([]);
        return () => {
          active = false;
        };
      }
      void loadClientFavoriteIds(userId).then((ids) => {
        if (active) setFavoriteIds(ids);
      });
      return () => {
        active = false;
      };
    }, [session?.user.id]),
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const accessToken = session?.access_token;
      if (!accessToken || !apiUrl) {
        setCurrentStay(null);
        return () => {
          active = false;
        };
      }
      void fetch(`${apiUrl}/v1/demo-bookings/current`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("No se pudo consultar la estadía.");
          const body = (await response.json()) as {
            stay: DemoStaySummary | null;
          };
          if (active) setCurrentStay(body.stay);
        })
        .catch(() => {
          if (active) setCurrentStay(null);
        });
      return () => {
        active = false;
      };
    }, [session?.access_token]),
  );
  const toggleFavorite = (optionId: string) => {
    if (!session?.user.id) {
      navigation.navigate("CustomerAccess", { mode: "sign-in" });
      return;
    }
    const next = favoriteIds.includes(optionId)
      ? favoriteIds.filter((id) => id !== optionId)
      : [...favoriteIds, optionId];
    setFavoriteIds(next);
    void saveClientFavoriteIds(session.user.id, next);
  };
  const localHostOptions = useMemo(
    () =>
      approvedHostSpots.flatMap((spot) => {
        const option = toParkingOption(spot);
        return option ? [option] : [];
      }),
    [approvedHostSpots],
  );
  const availableOptions = useMemo(() => {
    const knownOptionIds = new Set([
      ...parkingOptions.map(({ id }) => id),
      ...localHostOptions.map(({ id }) => id),
    ]);
    return [
      ...parkingOptions,
      ...localHostOptions,
      ...approvedCatalogOptions.filter(({ id }) => !knownOptionIds.has(id)),
    ];
  }, [approvedCatalogOptions, localHostOptions]);
  const suggestedDestinations = query.trim()
    ? suggestDestinations(query, destinations)
    : [];

  useEffect(() => {
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      setMapsSuggestions([]);
      setMapsSuggestionsLoading(false);
      return;
    }
    const input = query.trim();
    if (input.length < 2) {
      if (autocompleteTimerRef.current)
        clearTimeout(autocompleteTimerRef.current);
      autocompleteAbortRef.current?.abort();
      autocompleteAbortRef.current = null;
      autocompleteRequestVersionRef.current += 1;
      setMapsSuggestions([]);
      setMapsSuggestionsLoading(false);
      if (!input) mapsSessionTokenRef.current = null;
      return;
    }
    const controller = new AbortController();
    if (autocompleteTimerRef.current)
      clearTimeout(autocompleteTimerRef.current);
    autocompleteAbortRef.current?.abort();
    autocompleteAbortRef.current = controller;
    const requestVersion = ++autocompleteRequestVersionRef.current;
    const sessionToken =
      mapsSessionTokenRef.current ?? createMapsSessionToken();
    mapsSessionTokenRef.current = sessionToken;
    setMapsSuggestions([]);
    setMapsSuggestionsLoading(true);
    setMapsSearchMessage(null);
    const timer = setTimeout(() => {
      autocompleteTimerRef.current = null;
      void autocompleteMapsPlace(
        input,
        sessionToken,
        deviceLocation,
        controller.signal,
      )
        .then((suggestions) => {
          if (
            controller.signal.aborted ||
            requestVersion !== autocompleteRequestVersionRef.current
          )
            return;
          setMapsSuggestions(suggestions);
          setMapsSearchMessage(null);
        })
        .catch((error: unknown) => {
          if (
            controller.signal.aborted ||
            requestVersion !== autocompleteRequestVersionRef.current
          )
            return;
          setMapsSuggestions([]);
          setMapsSearchMessage(
            error instanceof Error
              ? error.message
              : "No se pudieron buscar direcciones.",
          );
        })
        .finally(() => {
          if (
            !controller.signal.aborted &&
            requestVersion === autocompleteRequestVersionRef.current
          )
            setMapsSuggestionsLoading(false);
        });
    }, 170);
    autocompleteTimerRef.current = timer;
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, deviceLocation]);

  const runSearch = (
    destinationQuery: string,
    destinationOverride?: Destination,
    focusNearest = false,
  ) => {
    const normalizedQuery = destinationQuery.trim();
    nearbySearchAbortRef.current?.abort();
    parkingInsightAbortRef.current?.abort();
    const nearbyController = new AbortController();
    nearbySearchAbortRef.current = nearbyController;
    placeResolveAbortRef.current?.abort();
    placeResolveAbortRef.current = null;
    copilotAutoSelectedGarageRef.current = focusNearest;
    setNavigationActive(false);
    mapPlaceRequestVersionRef.current += 1;
    const searchVersion = ++placesSearchVersionRef.current;
    const localDestination =
      destinationOverride ??
      suggestDestinations(normalizedQuery, destinations)[0];
    const localResults = searchParking(
      normalizedQuery,
      destinations,
      availableOptions,
    );
    const sameDestinationSearch =
      normalizeDestinationQuery(normalizedQuery) ===
        normalizeDestinationQuery(searchedQuery) &&
      Boolean(
        !localDestination ||
        (placesDestination &&
          Math.abs(placesDestination.latitude - localDestination.latitude) <
            0.00001 &&
          Math.abs(placesDestination.longitude - localDestination.longitude) <
            0.00001),
      );
    setDestinationChosen(normalizedQuery.length > 0);
    if (query.trim() !== destinationQuery.trim()) {
      skipNextAutocompleteRef.current = true;
      setQuery(destinationQuery);
    }
    setSearchedQuery(normalizedQuery);
    mapsSessionTokenRef.current = null;
    setMapsSuggestions([]);
    setMapsSuggestionsLoading(false);
    setPlacesDestination(localDestination ?? null);
    const googlePlaceId = destinationOverride?.id.startsWith("google-place:")
      ? destinationOverride.id.slice("google-place:".length)
      : null;
    setParkingInsightState(
      googlePlaceId ? { kind: "loading" } : { kind: "idle" },
    );
    if (googlePlaceId) {
      const insightController = new AbortController();
      parkingInsightAbortRef.current = insightController;
      void getMapsDestinationParkingInsight(googlePlaceId, insightController.signal)
        .then((response) => {
          if (
            !insightController.signal.aborted &&
            searchVersion === placesSearchVersionRef.current
          ) {
            setParkingInsightState({ kind: "result", response });
          }
        })
        .catch(() => {
          if (
            !insightController.signal.aborted &&
            searchVersion === placesSearchVersionRef.current
          ) {
            setParkingInsightState({ kind: "error" });
          }
        });
    }
    setMapsSearchMessage(null);
    if (!sameDestinationSearch) setFocusedOptionId(null);
    setHasSearched(true);
    if (!sameDestinationSearch) {
      setResultsFilter("all");
      setSheetExpanded(false);
      setResultsDrawerOpen(false);
    }
    if (localDestination) {
      if (!destinationOverride) setResults(localResults);
      else if (!sameDestinationSearch) setResults([]);
      setPlacesSearchLoading(true);
      void findNearbyParking(localDestination, nearbyController.signal)
        .then((nearby) => {
          if (
            nearbyController.signal.aborted ||
            searchVersion !== placesSearchVersionRef.current
          ) return;
          const places = nearby.places ?? [];
          if (places.length > 0) {
            const nearbyOptions = places
              .map((place) => toNearbyParkingOption(place, localDestination))
              .sort((left, right) => left.destinationDistanceMeters - right.destinationDistanceMeters);
            setResults(nearbyOptions);
            if (focusNearest) {
              const nearest = nearbyOptions[0];
              setFocusedOptionId(nearest?.id ?? null);
              copilotAutoSelectedGarageRef.current = Boolean(nearest);
              if (nearest) {
                announcedArrivalRef.current = null;
                announcedNavigationBriefRef.current = null;
              }
              setNavigationActive(Boolean(nearest));
            }
            setMapsSearchMessage(
              nearby.routeStatus === "unavailable"
                ? "Estacionamientos cercanos encontrados por Google Maps. La distancia mostrada es en línea recta; no se pudo calcular el recorrido a pie."
                : null,
            );
          } else if (destinationOverride) {
            setResults([]);
            if (focusNearest) {
              copilotAutoSelectedGarageRef.current = false;
              setNavigationActive(false);
            }
            setMapsSearchMessage(
              "No encontramos estacionamientos en un radio de 10 minutos a pie. Su disponibilidad no está verificada.",
            );
          } else {
            setResults(localResults);
            if (focusNearest) {
              copilotAutoSelectedGarageRef.current = false;
              setNavigationActive(false);
            }
            setMapsSearchMessage(
              "Google Maps no devolvió opciones cercanas; mostramos las referencias de demostración disponibles.",
            );
          }
        })
        .catch((error: unknown) => {
          if (
            nearbyController.signal.aborted ||
            searchVersion !== placesSearchVersionRef.current
          ) return;
          if (focusNearest) {
            copilotAutoSelectedGarageRef.current = false;
            setNavigationActive(false);
          }
          if (!sameDestinationSearch) {
            setResults(destinationOverride ? [] : localResults);
          }
          setMapsSearchMessage(
            destinationOverride
              ? error instanceof Error
                ? error.message
                : "No se pudo completar la búsqueda de estacionamientos."
              : "Google Maps todavía no está configurado; las opciones mostradas son referencias de demostración.",
          );
        })
        .finally(() => {
          if (
            !nearbyController.signal.aborted &&
            searchVersion === placesSearchVersionRef.current
          )
            setPlacesSearchLoading(false);
        });
      return;
    }
    setPlacesSearchLoading(false);
    setResults(searchParking(normalizedQuery, destinations, availableOptions));
  };

  const selectDestinationSuggestion = async (
    suggestion: DestinationPickerSuggestion,
    focusNearest = false,
  ) => {
    if (!suggestion.placeId) {
      mapsSessionTokenRef.current = null;
      runSearch(suggestion.name, undefined, focusNearest);
      return;
    }
    const sessionToken = suggestion.sessionToken ?? mapsSessionTokenRef.current;
    if (!sessionToken) {
      setMapsSearchMessage(
        "Volvé a escribir el destino para cargar sugerencias nuevas.",
      );
      return;
    }
    placeResolveAbortRef.current?.abort();
    const resolveController = new AbortController();
    placeResolveAbortRef.current = resolveController;
    setMapsSuggestionsLoading(true);
    try {
      const place = await resolveMapsPlace(
        suggestion.placeId,
        sessionToken,
        resolveController.signal,
      );
      if (resolveController.signal.aborted) return;
      mapsSessionTokenRef.current = null;
      setMapsSuggestions([]);
      runSearch(place.name, {
        id: `google-place:${place.placeId}`,
        name: place.name,
        area: place.address,
        searchTerms: [place.address],
        latitude: place.location.latitude,
        longitude: place.location.longitude,
      }, focusNearest);
    } catch (error) {
      if (resolveController.signal.aborted) return;
      setMapsSearchMessage(
        error instanceof Error
          ? error.message
          : "No pudimos ubicar ese destino.",
      );
    } finally {
      if (placeResolveAbortRef.current === resolveController) {
        placeResolveAbortRef.current = null;
        setMapsSuggestionsLoading(false);
      }
    }
  };

  const selectGoogleMapPlace = async (mapPlace: {
    placeId: string;
    name: string;
    location: { latitude: number; longitude: number };
  }) => {
    const requestVersion = ++mapPlaceRequestVersionRef.current;
    placeResolveAbortRef.current?.abort();
    const resolveController = new AbortController();
    placeResolveAbortRef.current = resolveController;
    nearbySearchAbortRef.current?.abort();
    parkingInsightAbortRef.current?.abort();
    placesSearchVersionRef.current += 1;
    const sessionToken = createMapsSessionToken();
    skipNextAutocompleteRef.current = true;
    setQuery(mapPlace.name);
    setMapsSuggestions([]);
    setMapsSearchMessage(`Buscando cocheras cerca de ${mapPlace.name}…`);
    setPlacesSearchLoading(true);

    let place: Destination = {
      id: `google-place:${mapPlace.placeId}`,
      name: mapPlace.name,
      area: mapPlace.name,
      searchTerms: [mapPlace.name],
      latitude: mapPlace.location.latitude,
      longitude: mapPlace.location.longitude,
    };

    try {
      const resolved = await resolveMapsPlace(
        mapPlace.placeId,
        sessionToken,
        resolveController.signal,
      );
      if (
        resolveController.signal.aborted ||
        requestVersion !== mapPlaceRequestVersionRef.current
      ) return;
      place = {
        id: `google-place:${resolved.placeId}`,
        name: resolved.name,
        area: resolved.address,
        searchTerms: [resolved.address],
        latitude: resolved.location.latitude,
        longitude: resolved.location.longitude,
      };
    } catch {
      if (resolveController.signal.aborted) return;
      // The map already supplies Google's place ID, name and coordinates.
      // Continue nearby search even when address details are unavailable.
    }

    if (
      resolveController.signal.aborted ||
      requestVersion !== mapPlaceRequestVersionRef.current
    ) return;
    runSearch(place.name, place);
  };
  const selectGoogleMapPlaceRef = useRef(selectGoogleMapPlace);
  selectGoogleMapPlaceRef.current = selectGoogleMapPlace;
  const onSelectGoogleMapPlace = useCallback(
    (place: {
      placeId: string;
      name: string;
      location: { latitude: number; longitude: number };
    }) => {
      void selectGoogleMapPlaceRef.current(place);
    },
    [],
  );

  const submitDestinationQuery = async () => {
    if (mapsSuggestions.length > 0) {
      const suggestion = mapsSuggestions[0]!;
      void selectDestinationSuggestion({
        id: suggestion.placeId,
        name: suggestion.name,
        address: suggestion.address,
        placeId: suggestion.placeId,
        sessionToken: mapsSessionTokenRef.current ?? undefined,
      });
      return;
    }
    const localMatch = suggestedDestinations[0];
    if (query.trim().length < 2) {
      setMapsSearchMessage("Escribí al menos 2 caracteres para buscar.");
      return;
    }
    if (autocompleteTimerRef.current) {
      clearTimeout(autocompleteTimerRef.current);
      autocompleteTimerRef.current = null;
    }
    autocompleteAbortRef.current?.abort();
    const requestVersion = ++autocompleteRequestVersionRef.current;
    const sessionToken =
      mapsSessionTokenRef.current ?? createMapsSessionToken();
    mapsSessionTokenRef.current = sessionToken;
    setMapsSuggestionsLoading(true);
    setMapsSearchMessage(null);
    try {
      const suggestions = await autocompleteMapsPlace(
        query.trim(),
        sessionToken,
        deviceLocation,
      );
      if (requestVersion !== autocompleteRequestVersionRef.current) return;
      setMapsSuggestions(suggestions);
      if (suggestions.length > 0) {
        const suggestion = suggestions[0]!;
        await selectDestinationSuggestion({
          id: suggestion.placeId,
          name: suggestion.name,
          address: suggestion.address,
          placeId: suggestion.placeId,
          sessionToken,
        });
      } else if (localMatch) {
        runSearch(localMatch.name);
      } else {
        setMapsSearchMessage(
          "No encontramos ese lugar. Probá otra forma de escribirlo o agregá la localidad.",
        );
      }
    } catch (error) {
      if (requestVersion !== autocompleteRequestVersionRef.current) return;
      if (localMatch) {
        runSearch(localMatch.name);
      } else {
        setMapsSearchMessage(
          error instanceof Error
            ? error.message
            : "No se pudo buscar el lugar. Revisá tu conexión e intentá de nuevo.",
        );
      }
    } finally {
      if (requestVersion === autocompleteRequestVersionRef.current) {
        setMapsSuggestionsLoading(false);
      }
    }
  };

  const handleMapVoiceTranscript = async (transcript: string) => {
    const normalized = transcript
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[¿?¡!.,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (/\b(zoom in|acerca el mapa|acercar el mapa|agranda el mapa|mas zoom)\b/.test(normalized)) {
      setMapVoiceCommand({ id: ++voiceCommandIdRef.current, action: "zoom_in" });
      setVoiceStatus("Acercando el mapa.");
      return;
    }
    if (/\b(aleja|alejar|zoom out|mas lejos|reduce el mapa)\b/.test(normalized)) {
      setMapVoiceCommand({ id: ++voiceCommandIdRef.current, action: "zoom_out" });
      setVoiceStatus("Alejando el mapa.");
      return;
    }
    if (/\b(mi ubicacion|donde estoy|centr(a|ar) el mapa|volv(e|er) a mi ubicacion)\b/.test(normalized)) {
      setMapVoiceCommand({ id: ++voiceCommandIdRef.current, action: "recenter" });
      setVoiceStatus("Centrando el mapa en tu ubicación.");
      return;
    }
    if (/\b(mas cercano|mas cercana|mas cerca de mi|estacionamiento cercano|cochera cercana|la mas cercana)\b/.test(normalized)) {
      setVoiceStatus("Buscando estacionamientos cerca de tu ubicación…");
      const location = deviceLocation ?? await requestDeviceLocation();
      if (!location) {
        setVoiceStatus("No pude obtener tu ubicación. Revisá el permiso de ubicación e intentá de nuevo.");
        return;
      }
      const currentLocationDestination: Destination = {
        id: "current-device-location",
        name: "Cerca de mí",
        area: "Tu ubicación actual",
        searchTerms: [],
        latitude: location.latitude,
        longitude: location.longitude,
      };
      runSearch("Cerca de mí", currentLocationDestination, true);
      setVoiceStatus("Buscando la cochera más cercana y mostrando el recorrido.");
      return;
    }

    const destinationQuery = transcript
      .replace(/^\s*(hola[, ]*)?/i, "")
      .replace(/^\s*(quiero ir|vamos|lle[vb]ame|busca(me)?|encontr(a|ame)|dir[ií]geme)\s+(a|al|hacia|hasta)?\s*/i, "")
      .replace(/^\s*(estacionamiento|cochera)s?\s+(cerca|por)\s+(de\s+)?/i, "")
      .replace(/[.,!?]+$/g, "")
      .trim();
    if (destinationQuery.length < 2) {
      setVoiceStatus("Decime un destino, por ejemplo: ‘Quiero ir al Alto Rosario’.");
      return;
    }

    skipNextAutocompleteRef.current = true;
    setQuery(destinationQuery);
    setMapsSuggestions([]);
    setMapsSearchMessage(null);
    setMapsSuggestionsLoading(false);
    setVoiceStatus(`Buscando ${destinationQuery} y estacionamientos cercanos…`);
    if (autocompleteTimerRef.current) clearTimeout(autocompleteTimerRef.current);
    autocompleteAbortRef.current?.abort();
    autocompleteRequestVersionRef.current += 1;
    const localMatch = suggestDestinations(destinationQuery, destinations)[0];
    if (localMatch) {
      runSearch(localMatch.name);
      setVoiceStatus(`Buscando estacionamientos cerca de ${localMatch.name}…`);
      return;
    }
    const sessionToken = createMapsSessionToken();
    mapsSessionTokenRef.current = sessionToken;
    try {
      const suggestions = await autocompleteMapsPlace(destinationQuery, sessionToken, deviceLocation);
      const firstSuggestion = suggestions[0];
      if (firstSuggestion) {
        await selectDestinationSuggestion({
          id: firstSuggestion.placeId,
          name: firstSuggestion.name,
          address: firstSuggestion.address,
          placeId: firstSuggestion.placeId,
          sessionToken,
        }, true);
        setVoiceStatus(`Mostrando opciones cerca de ${firstSuggestion.name}.`);
      } else if (localMatch) {
        runSearch(localMatch.name, undefined, true);
        setVoiceStatus(`Mostrando opciones cerca de ${localMatch.name}.`);
      } else {
        setVoiceStatus("No encontré ese destino. Probá decirlo de otra forma o agregar la localidad.");
      }
    } catch (error) {
      if (localMatch) {
        runSearch(localMatch.name, undefined, true);
        setVoiceStatus(`Mostrando opciones cerca de ${localMatch.name}.`);
      } else {
        setVoiceStatus(error instanceof Error ? error.message : "No pude buscar ese destino. Intentá otra vez.");
      }
    }
  };
  voiceHandlerRef.current = (transcript) => { void handleMapVoiceTranscript(transcript); };

  const toggleMapVoice = async () => {
    if (voiceActiveRef.current) {
      voiceActiveRef.current = false;
      setVoiceState("idle");
      setVoiceStatus("Escucha detenida.");
      try { ExpoSpeechRecognitionModule.stop(); } catch { /* no active session */ }
      return;
    }
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setVoiceStatus("El servicio de voz de Android no está disponible. Podés escribir el destino.");
      return;
    }
    setVoiceState("starting");
    setVoiceStatus("Preparando el micrófono…");
    try {
      let permission = await ExpoSpeechRecognitionModule.getMicrophonePermissionsAsync();
      if (!permission.granted && permission.canAskAgain)
        permission = await ExpoSpeechRecognitionModule.requestMicrophonePermissionsAsync();
      if (!permission.granted) {
        setVoiceState("idle");
        setVoiceStatus("Habilitá el permiso de micrófono para hablarle al mapa.");
        return;
      }
      voiceActiveRef.current = true;
      voiceHandledRef.current = false;
      ExpoSpeechRecognitionModule.start({
        lang: "es-AR",
        interimResults: false,
        continuous: false,
        recordingOptions: { persist: false },
      });
    } catch {
      voiceActiveRef.current = false;
      setVoiceState("idle");
      setVoiceStatus("No pude iniciar el micrófono. Probá otra vez.");
    }
  };

  const handleResultPress = (option: ParkingOption) => {
    if (option.locationApproximate) {
      navigation.navigate("ParkingOptionDetail", { optionId: option.id });
      return;
    }
    setFocusedOptionId(option.id);
    setSheetExpanded(false);
    setResultsDrawerOpen(false);
  };

  const onSelectMapPoint = useCallback((optionId: string | null) => {
    setFocusedOptionId(optionId);
    setSheetExpanded(false);
  }, []);
  const openResultsDrawer = useCallback(() => {
    setResultsDrawerOpen(true);
  }, []);
  const openMainMenu = useCallback(() => {
    navigation.navigate("MainMenu");
  }, [navigation]);
  const resultsRef = useRef(results);
  resultsRef.current = results;
  const onOpenMapOption = useCallback(
    (optionId: string, selectedOption?: ParkingOption) => {
      const option =
        selectedOption ??
        resultsRef.current.find((candidate) => candidate.id === optionId);
      navigation.navigate("ParkingOptionDetail", {
        optionId,
        ...(option?.dataSource === "google_places" ? { option } : {}),
      });
    },
    [navigation],
  );

  const handleQueryChange = (value: string) => {
    mapPlaceRequestVersionRef.current += 1;
    placesSearchVersionRef.current += 1;
    if (autocompleteTimerRef.current)
      clearTimeout(autocompleteTimerRef.current);
    autocompleteAbortRef.current?.abort();
    nearbySearchAbortRef.current?.abort();
    parkingInsightAbortRef.current?.abort();
    placeResolveAbortRef.current?.abort();
    placeResolveAbortRef.current = null;
    setMapsSuggestions([]);
    setMapsSuggestionsLoading(value.trim().length >= 2);
    setQuery(value);
    setMapsSearchMessage(null);
    setVoiceStatus(null);
    setPlacesSearchLoading(false);
  };

  const normalizedSearchedQuery = hasSearched
    ? normalizeDestinationQuery(searchedQuery)
    : "";
  const searchedDestination =
    normalizedSearchedQuery.length >= 4
      ? destinations.find((destination) =>
          [destination.name, ...destination.searchTerms].some((term) => {
            const normalizedTerm = normalizeDestinationQuery(term);
            return (
              normalizedTerm.length >= 4 &&
              (normalizedSearchedQuery.includes(normalizedTerm) ||
                normalizedTerm.includes(normalizedSearchedQuery))
            );
          }),
        )
      : undefined;
  const resultDestination =
    placesDestination ??
    searchedDestination ??
    (results.length
      ? destinations.find(
          (destination) => destination.id === results[0]?.destinationId,
        )
      : undefined);
  const searchedMapOptions = results.length ? results : null;
  const rawExploreMapOptions = useMemo(
    () =>
      searchedMapOptions
        ? searchedMapOptions
        : deviceLocation
          ? availableOptions.filter(
              (option) =>
                distanceBetweenCoordinates(deviceLocation, option) <= 8_000,
            )
          : availableOptions,
    [availableOptions, deviceLocation, searchedMapOptions],
  );
  const exploreMapOptions = useMemo(
    () =>
      rawExploreMapOptions.map((option) => {
        const ratingSummary = ratingSummaries[option.id];
        return {
          ...option,
          ...(ratingSummary?.average !== undefined
            ? {
                ratingSummary: {
                  average: ratingSummary.average,
                  count: ratingSummary.count,
                },
              }
            : {}),
        };
      }),
    [rawExploreMapOptions, ratingSummaries],
  );
  const unsortedDrawerOptions = hasSearched ? results : [];
  const drawerOptions = useMemo(
    () => sortParkingOptions(unsortedDrawerOptions, parkingSortPreference),
    [unsortedDrawerOptions, parkingSortPreference],
  );
  const cycleParkingSortPreference = () => {
    const next: ParkingSortPreference =
      parkingSortPreference === "default" ? "short_walk" : "default";
    setParkingSortPreference(next);
    void (
      next === "default"
        ? AsyncStorage.removeItem(PARKING_SORT_PREFERENCE_KEY)
        : AsyncStorage.setItem(PARKING_SORT_PREFERENCE_KEY, next)
    ).catch(() => undefined);
  };
  const drawerPrivateOptions = drawerOptions.filter(
    (option) => option.kind === "private_space",
  );
  const drawerInformationalOptions = drawerOptions.filter(
    (option) => option.kind !== "private_space",
  );
  const visiblePrivateDrawerOptions =
    resultsFilter === "informational" ? [] : drawerPrivateOptions;
  const visibleInformationalDrawerOptions =
    resultsFilter === "private" ? [] : drawerInformationalOptions;
  return (
    <Screen fullBleed decorativeBackdrop={false} contentStyle={mapStyles.screen}>
      <View style={mapStyles.mapStage}>
        <ParkingResultsMap
          destination={resultDestination}
          destinationIsCurrentLocation={resultDestination?.id === "current-device-location"}
          voiceCommand={mapVoiceCommand}
          options={hasSearched ? exploreMapOptions : []}
          focusOptionId={focusedOptionId}
          userLocation={deviceLocation}
          fullBleed
          controlTopInset={Math.max(spacing.md, insets.top + spacing.sm)}
          selectedCardBottomInset={
            Math.max(insets.bottom, spacing.md) + 238 + spacing.sm
          }
          onSelectPoint={onSelectMapPoint}
          onSelectGooglePlace={onSelectGoogleMapPlace}
          onOpenOption={onOpenMapOption}
          onOpenResults={
            hasSearched ? openResultsDrawer : undefined
          }
          onOpenMenu={openMainMenu}
          resultsCount={hasSearched ? drawerOptions.length : 0}
          onRouteInfoChange={handleRouteInfoChange}
          navigationActive={navigationActive}
          onNavigationActiveChange={handleNavigationActiveChange}
        />

        <View
          accessible
          accessibilityLabel={`Clima en ${weatherLocationLabel}: ${weatherSummary.temperature === null ? weatherSummary.label : `${weatherSummary.temperature} grados, ${weatherSummary.label}`}${weatherSummary.alert ? `. ${weatherSummary.alert.title}` : ""}`}
          style={[
            mapStyles.weatherPill,
            darkMode && mapStyles.weatherPillDark,
            { top: Math.max(insets.top, spacing.md) + spacing.xs },
          ]}
        >
          <View style={mapStyles.weatherHudTop}>
            <WeatherGlyph
              compact
              darkMode={darkMode}
              code={weatherSummary.code}
              isDay={weatherSummary.isDay}
            />
            <View style={mapStyles.weatherHudCopy}>
              <AppText style={[mapStyles.weatherHudTemperature, darkMode && mapStyles.weatherHudTemperatureDark]}>
                {weatherSummary.temperature === null
                  ? "—°"
                  : `${weatherSummary.temperature}°`}
              </AppText>
              <AppText
                color="onPrimaryMuted"
                variant="caption"
                numberOfLines={1}
                style={[mapStyles.weatherHudLocation, darkMode && mapStyles.weatherHudLocationDark]}
              >
                {weatherLocationLabel}
              </AppText>
            </View>
            {weatherSummary.alert ? (
              <View style={mapStyles.weatherAlertDot} />
            ) : null}
          </View>
        </View>

        <View
          style={[
            mapStyles.dock,
            darkMode && mapStyles.dockDark,
            { bottom: insets.bottom },
            sheetExpanded ? mapStyles.dockExpanded : mapStyles.dockCollapsed,
          ]}
        >
          <View
            style={[mapStyles.dockSearch, darkMode && mapStyles.dockSearchDark]}
          >
            <AnimatedPressable
              accessibilityRole="button"
              accessibilityLabel={
                sheetExpanded ? "Contraer buscador" : "Expandir buscador"
              }
              onPress={() => setSheetExpanded((expanded) => !expanded)}
              style={mapStyles.sheetHandleTarget}
            >
              <View
                style={[
                  mapStyles.sheetHandle,
                  darkMode && mapStyles.sheetHandleDark,
                ]}
              />
            </AnimatedPressable>

            <ScrollView
              style={[
                mapStyles.sheetScroll,
                { maxHeight: sheetExpanded ? "58%" : 164 },
              ]}
              contentContainerStyle={mapStyles.sheetContent}
              keyboardShouldPersistTaps="handled"
              removeClippedSubviews={false}
              showsVerticalScrollIndicator={false}
            >
              <WhereToCard
                compact
                onWeatherUpdate={handleWeatherUpdate}
                query={query}
                hasResults={
                  hasSearched &&
                  results.length > 0 &&
                  query.trim() === searchedQuery.trim()
                }
                suggestions={
                  hasSearched && results.length > 0
                    ? []
                    : [
                        ...(mapsSuggestions.length
                          ? mapsSuggestions.map((suggestion) => ({
                              id: `places:${suggestion.placeId}`,
                              name: suggestion.name,
                              address: suggestion.address,
                              placeId: suggestion.placeId,
                              sessionToken:
                                mapsSessionTokenRef.current ?? undefined,
                            }))
                          : suggestedDestinations.map((destination) => ({
                              id: destination.id,
                              name: destination.name,
                            }))),
                      ].slice(0, 6)
                }
                suggestionLabel={
                  mapsSuggestions.length ? "LUGARES · GOOGLE MAPS" : undefined
                }
                suggestionMessage={
                  mapsSearchMessage ??
                  (query.trim() &&
                  suggestedDestinations.length === 0 &&
                  mapsSuggestions.length === 0 &&
                  !mapsSuggestionsLoading
                    ? "Escribí una dirección o lugar para ver coincidencias."
                    : undefined)
                }
                suggestionsLoading={mapsSuggestionsLoading}
                voiceState={voiceState}
                voiceStatus={voiceStatus}
                onChangeText={handleQueryChange}
                onSearch={submitDestinationQuery}
                onSelectSuggestion={(suggestion) =>
                  void selectDestinationSuggestion(suggestion)
                }
                onCopilot={() => void toggleMapVoice()}
              />

              {mapRouteInfo ? (
                <View
                  accessibilityLabel={
                    mapRouteInfo.arrived
                      ? `Llegaste a tu destino: ${mapRouteInfo.destinationName ?? "destino"}`
                      : mapRouteInfo.isNavigating
                        ? `Recorrido iniciado hacia ${mapRouteInfo.destinationName ?? "destino"}. Restan ${mapRouteInfo.remainingDistanceMeters == null ? "calculando" : formatRouteDistance(mapRouteInfo.remainingDistanceMeters)}${mapRouteInfo.remainingDurationSeconds == null ? "" : `, aproximadamente ${formatRouteDuration(mapRouteInfo.remainingDurationSeconds)}`}`
                        : mapRouteInfo.status === "ready"
                      ? `Recorrido: ${mapRouteInfo.summary ?? "listo"}${showTrafficAdvisory ? `. Demora estimada de ${trafficDelayLabel}; no confirma disponibilidad de estacionamiento.` : ""}`
                      : mapRouteInfo.status === "unavailable"
                        ? `Ruta no disponible. ${mapRouteInfo.error ?? "Intentá de nuevo."}`
                        : "Calculando recorrido en Google Maps"
                  }
                  style={[
                    mapStyles.routeSummary,
                    darkMode && mapStyles.routeSummaryDark,
                  ]}
                >
                  {mapRouteInfo.status === "loading" ? (
                    <ActivityIndicator
                      size="small"
                      color={darkMode ? darkColors.primaryText : colors.primary}
                    />
                  ) : (
                    <AppIcon
                      name={
                        mapRouteInfo.status === "unavailable" ? "info" : "route"
                      }
                      size={16}
                      color={darkMode ? darkColors.primaryText : colors.primary}
                    />
                  )}
                  <View style={mapStyles.routeSummaryCopy}>
                    <AppText color="muted" variant="caption">
                      {mapRouteInfo.arrived
                        ? "DESTINO ALCANZADO"
                        : mapRouteInfo.isNavigating
                          ? "NAVEGACIÓN EN CURSO"
                          : "GOOGLE MAPS · RECORRIDO"}
                    </AppText>
                    <AppText
                      variant="caption"
                      numberOfLines={2}
                      style={mapStyles.routeSummaryText}
                    >
                      {mapRouteInfo.arrived
                        ? `Llegaste a ${mapRouteInfo.destinationName ?? "tu destino"}`
                        : mapRouteInfo.isNavigating
                          ? `Recorrido iniciado hacia ${mapRouteInfo.destinationName ?? "tu destino"} · restan ${mapRouteInfo.remainingDistanceMeters == null ? "calculando distancia" : formatRouteDistance(mapRouteInfo.remainingDistanceMeters)}${mapRouteInfo.remainingDurationSeconds == null ? "" : ` · ${formatRouteDuration(mapRouteInfo.remainingDurationSeconds)} aprox.`}`
                        : mapRouteInfo.status === "ready"
                        ? `${mapRouteInfo.destinationName ?? "Destino"} · ${mapRouteInfo.summary ?? "Recorrido listo"}`
                        : mapRouteInfo.status === "unavailable"
                          ? "No se pudo calcular la ruta"
                          : mapRouteInfo.status === "idle" && !deviceLocation
                            ? "Activá tu ubicación para calcular la ruta"
                            : mapRouteInfo.status === "idle"
                              ? "Seleccioná un lugar para calcular la ruta"
                              : "Calculando recorrido…"}
                    </AppText>
                    {showTrafficAdvisory ? (
                      <AppText
                        color="muted"
                        variant="caption"
                        numberOfLines={2}
                      >
                        Tránsito lento (+{trafficDelayLabel}); no confirma
                        plazas.
                      </AppText>
                    ) : null}
                  </View>
                  {mapRouteInfo.isNavigating || mapRouteInfo.arrived ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={mapRouteInfo.isNavigating ? "Cancelar recorrido" : "Cerrar aviso de llegada"}
                      onPress={() => {
                        setNavigationActive(false);
                        setMapRouteInfo(null);
                        void Speech.stop();
                      }}
                      hitSlop={8}
                      style={({ pressed }) => [
                        mapStyles.routeStopButton,
                        darkMode && mapStyles.routeStopButtonDark,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppIcon name={mapRouteInfo.isNavigating ? "close" : "check"} size={16} color={darkMode ? darkColors.primaryText : colors.primary} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {hasSearched &&
              placesDestination?.id.startsWith("google-place:") &&
              parkingInsightState.kind !== "idle" ? (
                <View
                  accessibilityLabel={
                    parkingInsightState.kind === "loading"
                      ? "Consultando facilidad para estacionar cerca del destino"
                      : "Estimación general de Google sobre estacionar cerca del destino"
                  }
                  style={[
                    mapStyles.parkingInsight,
                    darkMode && mapStyles.parkingInsightDark,
                  ]}
                >
                  <AppIcon
                    name="info"
                    size={15}
                    color={darkMode ? darkColors.primaryText : colors.primary}
                  />
                  <View style={mapStyles.parkingInsightCopy}>
                    <AppText color="muted" variant="caption">
                      FACILIDAD PARA ESTACIONAR · GOOGLE
                    </AppText>
                    <AppText variant="label">
                      {parkingInsightState.kind === "loading"
                        ? "Consultando…"
                        : parkingInsightState.kind === "error"
                          ? "Estimación no disponible ahora"
                          : parkingInsightState.response.status === "disabled"
                            ? "Estimación pendiente de habilitar"
                            : parkingInsightState.response.status === "no_data"
                              ? "Google no tiene una estimación para este destino"
                              : parkingInsightState.response.availability ===
                                  "PLENTY"
                                ? "Suele ser fácil encontrar lugar"
                                : parkingInsightState.response.availability ===
                                    "SOMEWHAT_DIFFICULT"
                                  ? "Puede costar encontrar lugar"
                                  : "Suele ser difícil estacionar"}
                    </AppText>
                    {parkingInsightState.kind === "result" &&
                    parkingInsightState.response.status === "available" ? (
                      <AppText color="muted" variant="caption">
                        Estimación general; no confirma cupos.
                      </AppText>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {placesSearchLoading ? (
                <AppText color="muted" variant="caption">
                  Buscando estacionamientos a hasta 10 minutos a pie…
                </AppText>
              ) : null}
              {hasSearched && !placesSearchLoading && mapsSearchMessage ? (
                <Surface style={mapStyles.currentStay}>
                  <AppText variant="caption">{mapsSearchMessage}</AppText>
                </Surface>
              ) : null}

              {currentStay ? (
                <Surface elevated style={mapStyles.currentStay}>
                  <View style={mapStyles.currentStayTop}>
                    <View style={mapStyles.stayIcon}>
                      <AppIcon
                        name="garage"
                        size={17}
                        color={colors.onPrimary}
                      />
                    </View>
                    <View style={mapStyles.stayCopy}>
                      <AppText
                        color="onPrimaryMuted"
                        variant="caption"
                        style={mapStyles.kicker}
                      >
                        ESTADÍA ACTIVA · DEMO
                      </AppText>
                      <AppText
                        color="onPrimary"
                        variant="label"
                        numberOfLines={1}
                      >
                        {currentStay.title}
                      </AppText>
                    </View>
                    <AppText color="onPrimary" variant="caption">
                      {formatRosarioTime(currentStay.endsAt)}
                    </AppText>
                  </View>
                  <Action
                    label="Consultar o extender"
                    variant="secondary"
                    onPress={() =>
                      navigation.navigate("Copilot", {
                        stayId: currentStay.bookingId,
                        startExtension: true,
                      })
                    }
                  />
                </Surface>
              ) : null}
            </ScrollView>
          </View>
        </View>

        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <Animated.View
            pointerEvents={resultsDrawerOpen ? "auto" : "none"}
            style={[
              mapStyles.drawerBackdrop,
              {
                opacity: drawerProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 0.36],
                }),
              },
            ]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setResultsDrawerOpen(false)}
            />
          </Animated.View>
          <Animated.View
            pointerEvents={resultsDrawerOpen ? "auto" : "none"}
            style={[
              mapStyles.resultsDrawer,
              darkMode && mapStyles.resultsDrawerDark,
              {
                width: resultsDrawerWidth,
                top: Math.max(insets.top, spacing.md) + 194,
                bottom: Math.max(insets.bottom, spacing.md) + 112,
                transform: [
                  {
                    translateX: drawerProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [resultsDrawerWidth + spacing.lg, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={mapStyles.drawerHeader}>
              <View style={mapStyles.drawerHeadingCopy}>
                <AppText color="default" variant="title" numberOfLines={1}>
                  {placesSearchLoading
                    ? "Buscando estacionamientos…"
                    : `${drawerOptions.length} ${drawerOptions.length === 1 ? "opción" : "opciones"}`}
                </AppText>
                <AppText
                  color="muted"
                  variant="caption"
                  numberOfLines={1}
                >
                  Cerca de{" "}
                  {resultDestination?.name ??
                    (deviceLocation ? weatherLocationLabel : "Rosario")}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar resultados"
                onPress={() => setResultsDrawerOpen(false)}
                style={[
                  mapStyles.drawerClose,
                  darkMode && mapStyles.drawerCloseDark,
                ]}
              >
                <AppIcon name="close" size={18} color={colors.primary} />
              </Pressable>
            </View>
            <View
              style={[
                mapStyles.drawerActions,
                darkMode && mapStyles.drawerActionsDark,
              ]}
            >
              <View style={mapStyles.preferenceControl}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Preferencia de resultados: ${getParkingSortLabel(parkingSortPreference)}. Se guarda en este dispositivo. Tocar para cambiar.`}
                  onPress={cycleParkingSortPreference}
                  style={[
                    mapStyles.preferenceButton,
                    darkMode && mapStyles.preferenceButtonDark,
                  ]}
                >
                  <AppIcon
                    name="walk"
                    size={15}
                    color={darkMode ? darkColors.primaryText : colors.primary}
                  />
                  <AppText
                    color="primary"
                    variant="caption"
                    numberOfLines={1}
                    style={mapStyles.preferenceButtonText}
                  >
                    Priorizar: {getParkingSortLabel(parkingSortPreference)}
                  </AppText>
                  <AppIcon
                    name="arrow-right"
                    size={14}
                    color={darkMode ? darkColors.primaryText : colors.primary}
                  />
                </Pressable>
                <AppText
                  color="muted"
                  variant="caption"
                  style={mapStyles.preferenceHint}
                >
                  Se guarda en este dispositivo; tocá para cambiarla.
                </AppText>
              </View>
              <View style={mapStyles.filterRow}>
                <ResultsFilterButton
                  count={drawerOptions.length}
                  icon="list"
                  label="Todas"
                  onPress={() => setResultsFilter("all")}
                  selected={resultsFilter === "all"}
                />
                <ResultsFilterButton
                  count={drawerPrivateOptions.length}
                  icon="garage"
                  label="Privadas"
                  onPress={() => setResultsFilter("private")}
                  selected={resultsFilter === "private"}
                />
                <ResultsFilterButton
                  count={drawerInformationalOptions.length}
                  icon="info"
                  label="Info"
                  onPress={() => setResultsFilter("informational")}
                  selected={resultsFilter === "informational"}
                />
              </View>
              {hasSearched ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    placesSearchVersionRef.current += 1;
                    setHasSearched(false);
                    setResults([]);
                    setPlacesDestination(null);
                    setMapsSearchMessage(null);
                    setPlacesSearchLoading(false);
                    setSearchedQuery("");
                    setQuery("");
                    setFocusedOptionId(null);
                    setDestinationChosen(false);
                    setResultsDrawerOpen(false);
                    setSheetExpanded(false);
                  }}
                >
                  <AppText
                    color="primary"
                    variant="caption"
                    style={mapStyles.clearSearchText}
                  >
                    Limpiar búsqueda
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            <ScrollView
              style={mapStyles.drawerScroll}
              contentContainerStyle={mapStyles.drawerContent}
              showsVerticalScrollIndicator={false}
            >
              {placesSearchLoading ? (
                <View style={mapStyles.drawerLoading}>
                  <ActivityIndicator color={darkMode ? darkColors.primaryText : colors.primary} />
                  <AppText color="muted" variant="caption">
                    Consultando opciones cercanas en Google Maps…
                  </AppText>
                </View>
              ) : null}
              {visiblePrivateDrawerOptions.length ? (
                <View style={mapStyles.resultGroup}>
                  <AppText color="default" variant="label">
                    Cocheras privadas
                  </AppText>
                  {visiblePrivateDrawerOptions.map((option, index) => (
                    <Entrance delay={index * 35} key={option.id}>
                      <ParkingResultCard
                        option={option}
                        rank={index + 1}
                        compact
                        ratingSummary={ratingSummaries[option.id]}
                        isFavorite={favoriteIds.includes(option.id)}
                        onToggleFavorite={() => toggleFavorite(option.id)}
                        onPress={() => handleResultPress(option)}
                      />
                    </Entrance>
                  ))}
                </View>
              ) : null}
              {visibleInformationalDrawerOptions.length ? (
                <View style={mapStyles.resultGroup}>
                  <AppText color="default" variant="label">
                    Referencias informativas
                  </AppText>
                  {visibleInformationalDrawerOptions.map((option, index) => (
                    <Entrance delay={index * 35} key={option.id}>
                      <ParkingResultCard
                        option={option}
                        rank={index + 1}
                        compact
                        ratingSummary={ratingSummaries[option.id]}
                        isFavorite={favoriteIds.includes(option.id)}
                        onToggleFavorite={() => toggleFavorite(option.id)}
                        onPress={() => handleResultPress(option)}
                      />
                    </Entrance>
                  ))}
                </View>
              ) : null}
              {visiblePrivateDrawerOptions.length === 0 &&
              visibleInformationalDrawerOptions.length === 0 ? (
                <StatePanel
                  kind="empty"
                  title={
                    mapsSearchMessage && hasSearched
                      ? "No se pudieron cargar opciones"
                      : drawerOptions.length
                        ? "No hay opciones en este filtro"
                        : "No hay cocheras para mostrar"
                  }
                  description={
                    mapsSearchMessage && hasSearched
                      ? mapsSearchMessage
                      : drawerOptions.length
                        ? "Probá otra categoría para ver el resto de los resultados."
                        : hasSearched
                          ? "No encontramos estacionamientos cerca de ese destino."
                          : "Todavía no hay estacionamientos cargados cerca de esta zona."
                  }
                  action={
                    drawerOptions.length ? (
                      <Action
                        label={`Mostrar todas (${drawerOptions.length})`}
                        onPress={() => setResultsFilter("all")}
                        variant="secondary"
                      />
                    ) : mapsSearchMessage && hasSearched ? (
                      <Action
                        label="Reintentar búsqueda"
                        onPress={() => void submitDestinationQuery()}
                        variant="secondary"
                      />
                    ) : undefined
                  }
                />
              ) : null}
            </ScrollView>
          </Animated.View>
        </View>
      </View>
    </Screen>
  );
}

function sortParkingOptions(
  options: readonly ParkingOption[],
  preference: ParkingSortPreference,
): ParkingOption[] {
  const indexed = options.map((option, index) => ({ option, index }));
  if (preference === "default") return indexed.map(({ option }) => option);
  const walkingMinutes = (option: ParkingOption) =>
    option.distanceSource === "walking_route" &&
    option.walkingDurationSeconds != null
      ? option.walkingDurationSeconds
      : Number.POSITIVE_INFINITY;
  return indexed
    .sort((left, right) => {
      if (preference === "short_walk") {
        return (
          walkingMinutes(left.option) - walkingMinutes(right.option) ||
          left.index - right.index
        );
      }
      return (
        walkingMinutes(left.option) - walkingMinutes(right.option) ||
        left.index - right.index
      );
    })
    .map(({ option }) => option);
}

function getParkingSortLabel(preference: ParkingSortPreference): string {
  switch (preference) {
    case "short_walk":
      return "menor caminata";
    default:
      return "orden recomendado";
  }
}

interface ResultsFilterButtonProps {
  count: number;
  icon: "list" | "garage" | "info";
  label: string;
  onPress: () => void;
  selected: boolean;
}

function ResultsFilterButton({
  count,
  icon,
  label,
  onPress,
  selected,
}: ResultsFilterButtonProps) {
  const { darkMode } = useAppExperience();
  return (
    <AnimatedPressable
      accessibilityLabel={`${label}, ${count} opciones`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterButton,
        darkMode && styles.filterButtonDark,
        selected && styles.filterButtonSelected,
        darkMode && selected && styles.filterButtonSelectedDark,
        pressed && styles.filterButtonPressed,
      ]}
    >
      <View
        style={[
          styles.filterIconBadge,
          darkMode && styles.filterIconBadgeDark,
          selected && styles.filterIconBadgeSelected,
          darkMode && selected && styles.filterIconBadgeSelectedDark,
        ]}
      >
        <AppIcon
          name={icon}
          size={18}
          color={
            selected
              ? colors.onPrimary
              : darkMode
                ? darkColors.primary
                : colors.primary
          }
        />
      </View>
      <AppText
        color={selected ? "onPrimary" : "primary"}
        variant="caption"
        numberOfLines={2}
        style={styles.filterLabel}
      >
        {label}
      </AppText>
      <View
        style={[
          styles.filterCount,
          darkMode && styles.filterCountDark,
          selected && styles.filterCountSelected,
          darkMode && selected && styles.filterCountSelectedDark,
        ]}
      >
        <AppText
          color={selected ? "primary" : "muted"}
          variant="caption"
          style={styles.filterCountText}
        >
          {count}
        </AppText>
      </View>
    </AnimatedPressable>
  );
}

function formatRosarioTime(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatRouteDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(0, Math.round(meters))} m`;
  return `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} km`;
}

function formatRouteDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
}

function buildCopilotNavigationBrief(
  route: MapRouteInfo,
  option: ParkingOption | undefined,
  options: readonly ParkingOption[],
  weather: WeatherSummary,
  weatherLocation: string,
  selectedByCopilot: boolean,
): string {
  const garageName = route.destinationName ?? option?.title ?? "el garage elegido";
  const parts = [`Copilot. Iniciamos el recorrido hacia ${garageName}.`];

  if (option) {
    const comparableOptions = options.filter(
      (candidate) =>
        candidate.destinationId === option.destinationId &&
        candidate.distanceSource === option.distanceSource,
    );
    const nearest = [...comparableOptions].sort(
      (left, right) =>
        left.destinationDistanceMeters - right.destinationDistanceMeters,
    )[0];
    const distance = formatRouteDistance(option.destinationDistanceMeters);
    const distanceKind =
      option.distanceSource === "walking_route"
        ? "de caminata"
        : "en línea recta";
    const walkingTime =
      option.distanceSource === "walking_route" &&
      option.walkingDurationSeconds != null
        ? `, unos ${formatRouteDuration(option.walkingDurationSeconds)} a pie`
        : "";
    const searchTarget = route.searchIsCurrentLocation
      ? "tu ubicación"
      : route.searchDestinationName ?? "el destino";
    const isNearest = nearest?.id === option.id;

    if (selectedByCopilot) {
      const nearestReason =
        isNearest && comparableOptions.length > 1;
      const selectionReason =
        nearestReason
          ? `es la opción con menor distancia ${distanceKind} a ${searchTarget} entre las opciones encontradas`
          : `está a ${distance} ${distanceKind} de ${searchTarget}${walkingTime}`;
      parts.push(
        `Te propuse esta cochera por cercanía: ${selectionReason}${nearestReason ? `, ${distance}${walkingTime}` : ""}.`,
      );
    } else {
      parts.push(
        `La seleccionaste en el mapa; está a ${distance} ${distanceKind} de ${searchTarget}${walkingTime}.`,
      );
    }
  }

  if (route.distanceMeters != null && route.remainingDurationSeconds != null) {
    const trafficContext = route.summary?.includes("tránsito actual")
      ? " con el tránsito actual"
      : "";
    parts.push(
      `La ruta en auto mide ${formatRouteDistance(route.distanceMeters)} y estima ${formatRouteDuration(route.remainingDurationSeconds)}${trafficContext}.`,
    );
  }

  if (weather.temperature != null) {
    const spokenWeatherLocation = /buscando/i.test(weatherLocation)
      ? "tu zona"
      : weatherLocation;
    parts.push(
      `En ${spokenWeatherLocation} hay ${weather.temperature} grados y ${weather.label}.`,
    );
  }
  if (weather.alert) {
    parts.push(
      `El pronóstico señala ${weather.alert.title.toLocaleLowerCase("es")}; no es una alerta oficial.`,
    );
  }
  if (
    option?.hostDetails?.covered === "covered" &&
    /lluv|llov|torment|graniz/i.test(weather.label)
  ) {
    parts.push("La ficha indica que es cubierta, algo práctico con lluvia.");
  }

  if (option?.availabilityReport?.fresh) {
    const spaces = option.availabilityReport.availableSpaces;
    parts.push(
      spaces == null
        ? "El anfitrión informó disponibilidad recientemente."
        : `El anfitrión informó ${spaces} lugares disponibles recientemente.`,
    );
  } else {
    parts.push("La disponibilidad no está confirmada.");
  }

  return parts.join(" ");
}

function distanceBetweenCoordinates(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  publishGarageCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  publishGarageIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  publishGarageCopy: {
    flex: 1,
    minWidth: 150,
    gap: spacing.xs,
  },
  publishGarageAction: {
    flexBasis: "100%",
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  currentStayCard: {
    gap: spacing.sm,
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  currentStayHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  currentStayIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  currentStayEyebrow: { letterSpacing: 0.8, fontWeight: "800" },
  currentStayMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  currentStayAction: {
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  brandRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  brandName: {
    letterSpacing: 1.2,
  },
  locationPill: {
    marginLeft: "auto",
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.accentMuted,
  },
  locationPillDark: { backgroundColor: darkColors.accentMuted },
  locationDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  accountButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.secondarySurface,
  },
  accountButtonDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  accountButtonPressed: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  accountButtonPressedDark: {
    backgroundColor: darkColors.secondaryPressed,
    borderColor: darkColors.primary,
  },
  heroRouteArt: {
    position: "absolute",
    top: -25,
    right: -15,
    width: 150,
    height: 165,
    opacity: 0.28,
  },
  heroRoadOne: {
    position: "absolute",
    top: -20,
    right: 53,
    width: 2,
    height: 220,
    backgroundColor: "#C2DCCE",
    transform: [{ rotate: "38deg" }],
  },
  heroRoadTwo: {
    position: "absolute",
    top: -20,
    right: -4,
    width: 2,
    height: 220,
    backgroundColor: "#C2DCCE",
    transform: [{ rotate: "-38deg" }],
  },
  heroRoutePoint: {
    position: "absolute",
    top: 50,
    right: 37,
    width: 18,
    height: 18,
    borderWidth: 4,
    borderColor: colors.accentMuted,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  eyebrow: {
    letterSpacing: 1.1,
    fontWeight: "700",
  },
  section: {
    gap: spacing.md,
  },
  exploreMapSection: {
    gap: spacing.sm,
  },
  filterSection: {
    gap: spacing.xs,
  },
  results: {
    gap: spacing.lg,
  },
  resultGroup: {
    gap: spacing.md,
  },
  filters: {
    marginTop: spacing.sm,
    flexDirection: "row",
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.resultCard,
  },
  filterButtonSelected: {
    backgroundColor: colors.primary,
  },
  filterButtonDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  filterButtonSelectedDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primary,
  },
  filterButtonPressed: {
    opacity: 0.86,
  },
  filterIconBadge: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  filterIconBadgeDark: { backgroundColor: darkColors.primaryMuted },
  filterIconBadgeSelected: {
    backgroundColor: colors.primaryPressed,
  },
  filterIconBadgeSelectedDark: { backgroundColor: darkColors.primaryPressed },
  filterLabel: {
    minHeight: 0,
    textAlign: "center",
    fontWeight: "600",
    fontSize: 10,
    lineHeight: 13,
    flexShrink: 1,
  },
  filterCount: {
    minWidth: 19,
    minHeight: 19,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  filterCountDark: { backgroundColor: darkColors.primaryMuted },
  filterCountSelected: {
    backgroundColor: colors.surface,
  },
  filterCountSelectedDark: { backgroundColor: darkColors.surface },
  filterCountText: {
    fontWeight: "700",
  },
  emptyFilterCard: {
    gap: spacing.md,
  },
  resultsHero: {
    position: "relative",
    overflow: "hidden",
    gap: spacing.md,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 24,
    backgroundColor: colors.primaryPressed,
  },
  resultsHeroTopline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  resultsHeroCount: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  resultsHeroCountDark: { backgroundColor: darkColors.primaryMuted },
  resultsHeroTitle: {
    maxWidth: 280,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  resultsHeroArea: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  mapHeading: {
    gap: spacing.xs,
  },
});

const mapStyles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 0,
    overflow: "hidden",
    backgroundColor: colors.background,
  },
  mapStage: {
    flex: 1,
    width: "100%",
    alignSelf: "stretch",
    position: "relative",
    overflow: "hidden",
  },
  pressed: { opacity: 0.78 },
  drawerBackdrop: {
    ...StyleSheet.absoluteFill,
    zIndex: 12,
    backgroundColor: "rgba(3,5,12,0.46)",
  },
  resultsDrawer: {
    position: "absolute",
    right: spacing.sm,
    zIndex: 13,
    overflow: "hidden",
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.xl,
    backgroundColor: "rgba(255,255,255,0.98)",
    elevation: 18,
    shadowColor: "#101725",
    shadowOffset: { width: -6, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
  },
  resultsDrawerDark: {
    borderColor: darkColors.resultCardBorder,
    backgroundColor: "rgba(8,8,23,0.98)",
  },
  drawerHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  drawerHeadingCopy: { flex: 1, minWidth: 0, gap: 2 },
  drawerLoading: {
    minHeight: 92,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  drawerClose: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  drawerCloseDark: { backgroundColor: darkColors.primaryMuted },
  drawerActions: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(220,237,228,0.24)",
  },
  drawerActionsDark: { borderBottomColor: darkColors.border },
  preferenceButton: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: "rgba(154,199,164,0.42)",
    borderRadius: radii.full,
    backgroundColor: "rgba(33,57,43,0.84)",
  },
  preferenceButtonDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  preferenceButtonText: { flex: 1, fontWeight: "700" },
  preferenceControl: { gap: 2 },
  preferenceHint: { paddingHorizontal: spacing.md, fontSize: 10 },
  clearSearchText: {
    alignSelf: "flex-end",
    fontWeight: "700",
    paddingVertical: spacing.xs,
  },
  drawerScroll: { flex: 1, minHeight: 0 },
  drawerContent: { gap: spacing.lg, paddingBottom: spacing.lg },
  parkingInsight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
  },
  parkingInsightDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  parkingInsightCopy: { flex: 1, minWidth: 0, gap: 2 },
  dock: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    zIndex: 6,
    overflow: "hidden",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.88)",
    borderRadius: 26,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    elevation: 10,
    shadowColor: "#15231B",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 22,
  },
  dockDark: {
    backgroundColor: "rgba(13, 20, 31, 0.96)",
    borderColor: "rgba(169, 203, 255, 0.24)",
  },
  dockCollapsed: { maxHeight: 234 },
  dockExpanded: { maxHeight: "74%" },
  dockSearch: {
    flexShrink: 1,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dockSearchDark: { borderBottomColor: darkColors.border },
  sheetHandleTarget: {
    minHeight: 19,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 2,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: radii.full,
    backgroundColor: colors.border,
  },
  sheetHandleDark: { backgroundColor: darkColors.border },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { gap: spacing.sm, paddingBottom: spacing.xs },
  weatherPill: {
    position: "absolute",
    left: spacing.md,
    zIndex: 7,
    minWidth: 122,
    maxWidth: 236,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.96)",
    elevation: 9,
    shadowColor: "#183226",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  weatherPillDark: {
    borderColor: darkColors.border,
    backgroundColor: "rgba(12,18,29,0.96)",
  },
  weatherHudTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  weatherHudCopy: { flexShrink: 1, minWidth: 58 },
  routeSummary: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.md,
    backgroundColor: colors.infoSurface,
  },
  routeSummaryDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  routeSummaryCopy: { flex: 1, minWidth: 0, gap: 2 },
  routeSummaryText: { fontSize: 11, lineHeight: 14, fontWeight: "700" },
  routeStopButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  routeStopButtonDark: {
    borderColor: darkColors.accent,
    backgroundColor: darkColors.surface,
  },
  weatherAlertDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 9,
    height: 9,
    borderWidth: 1.5,
    borderColor: colors.surface,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  weatherHudTemperature: {
    color: colors.text,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  weatherHudTemperatureDark: { color: darkColors.text },
  weatherHudLocation: {
    maxWidth: 110,
    color: colors.primaryText,
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "800",
    letterSpacing: 0.25,
    textAlign: "center",
  },
  weatherHudLocationDark: { color: darkColors.text },
  currentStay: {
    gap: spacing.sm,
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  currentStayTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  stayIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  stayCopy: { flex: 1, gap: 2 },
  kicker: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  filterRow: { flexDirection: "row", gap: spacing.xs },
  resultGroup: { gap: spacing.sm },
});
