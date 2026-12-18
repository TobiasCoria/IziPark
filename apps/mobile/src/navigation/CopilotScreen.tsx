import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AnimatedPressable,
  AppIcon,
  AppText,
  Screen,
  Surface,
  TextField,
  useReducedMotion,
} from "../components";
import { destinations, parkingOptions } from "../home/fixtures";
import type { Destination, ParkingOption } from "../home/fixtures";
import type {
  AccountMovement,
  CopilotAnswerResponse,
  ConfirmDemoExtensionResponse,
  DemoExtensionQuoteResponse,
  DemoStaySummary,
  SaveParkedLocationRequest,
  SavedParkedLocationResponse,
} from "@izipark/contracts";
import { ParkingResultsMap } from "../home/ParkingResultsMap";
import type { MapRouteInfo } from "../home/ParkingResultsMap";
import { CopilotRecommendationCard } from "./CopilotRecommendationCard";
import { getParkingMapUrl } from "../home/parkingNavigation";
import {
  autocompleteMapsPlace,
  createMapsSessionToken,
  findNearbyParking,
  getMapsRoute,
  resolveMapsPlace,
  toNearbyParkingOption,
} from "../home/mapsSearch";
import { normalizeDestinationQuery, searchParking } from "../home/search";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import { loadDemoHostSpots } from "./demoHostSpots";
import type { DemoHostSpot } from "./demoHostSpots";
import {
  getAvailableHostBalance,
  loadDemoHostFinance,
} from "./demoHostFinance";
import { getDemoWalletBalance, loadDemoWallet } from "./demoWallet";
import { loadApprovedHostCatalog, toParkingOption } from "./hostSpotCatalog";
import { loadAccountMovements } from "./accountMovements";
import {
  COPILOT_SPEECH_VOICE_KEY,
  COPILOT_VOICE_PREFERENCE_KEY,
  COPILOT_SPEECH_VOLUME,
  getAndroidSpanishVoices,
  getDefaultAndroidSpanishVoice,
} from "./speechPreferences";
import type { RootStackScreenProps } from "./types";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  optionIds?: string[];
  officialAlertLink?: boolean;
  navigationOptionId?: string;
  bookingOptionId?: string;
  hostTask?: {
    label: string;
    route: "HostHome" | "HostSetup" | "HostPayouts";
  };
};

interface DemoPaymentMethod {
  id: string;
  alias: string;
  cardholder: string;
  brand: string;
  lastFour: string;
  expirationMonth: number;
  expirationYear: number;
  isDefault: boolean;
}

const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(
  /\/$/,
  "",
);
const CURRENT_LOCATION_NEARBY_SEARCH_ID = "copilot-nearby-current-location";
const SMN_ALERTS_URL = "https://ws2.smn.gob.ar/alertas";
const WEATHER_TIME_ZONE = "America/Argentina/Buenos_Aires";
const makeBriefVoiceReply = (value: string) => {
  const sentences = value.match(/[^.!?]+[.!?]?/g) ?? [value];
  const opening = sentences[0]?.trim() ?? value;
  const limitation = sentences.find((sentence) =>
    /\b(?:no confirma|no puedo confirmar|sin confirmar|no est[aá] (?:verificada|confirmado)|no est[aá]n confirmados|no hay cupos verificados|no reemplaza|no representa)\b/i.test(
      sentence,
    ),
  );
  const brief = [opening, limitation?.trim()]
    .filter(
      (sentence, index, all) =>
        Boolean(sentence) && all.indexOf(sentence) === index,
    )
    .join(" ");
  return brief.length > 280 ? `${brief.slice(0, 277).trimEnd()}…` : brief;
};
const extractProbabilitySearchQuery = (value: string) =>
  value
    .match(
      /\b(?:en|cerca de la|cerca del|cerca de|cercano a|cercana a|pr[oó]ximo a|pr[oó]xima a)\s+(.+)$/i,
    )?.[1]
    ?.replace(/^(?:el|la|los|las|del|de la)\s+/i, "")
    ?.replace(/[?.!,;]+$/g, "")
    .trim();
const ROSARIO_WEATHER_DESTINATION: Destination = {
  id: "rosario-city",
  name: "Rosario, Santa Fe",
  area: "Rosario, Santa Fe",
  searchTerms: [],
  latitude: -32.9442,
  longitude: -60.6505,
};

interface WeatherForecastPayload {
  current?: { temperature_2m?: unknown; weather_code?: unknown };
  hourly?: {
    temperature_2m?: unknown;
    precipitation_probability?: unknown;
    time?: unknown;
    weather_code?: unknown;
  };
}

interface DestinationWeatherSummary {
  temperature: number;
  condition: string;
  rainChance: number | null;
  hailForecast: boolean;
}

async function loadDestinationWeather(
  destination: Destination,
): Promise<DestinationWeatherSummary> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(destination.latitude));
  url.searchParams.set("longitude", String(destination.longitude));
  url.searchParams.set("current", "temperature_2m,weather_code");
  url.searchParams.set(
    "hourly",
    "temperature_2m,precipitation_probability,weather_code",
  );
  url.searchParams.set("forecast_hours", "6");
  url.searchParams.set("timezone", WEATHER_TIME_ZONE);

  const response = await fetch(url);
  if (!response.ok) throw new Error("El pronóstico no está disponible.");
  const payload = (await response.json()) as WeatherForecastPayload;
  const temperature = payload.current?.temperature_2m;
  const code = payload.current?.weather_code;
  const hourlyCodes = Array.isArray(payload.hourly?.weather_code)
    ? payload.hourly.weather_code
    : [];
  const probabilities = Array.isArray(payload.hourly?.precipitation_probability)
    ? payload.hourly.precipitation_probability
    : [];

  if (typeof temperature !== "number" || typeof code !== "number") {
    throw new Error("El pronóstico llegó incompleto.");
  }

  const rainChanceValues = probabilities.filter(
    (value): value is number => typeof value === "number",
  );
  return {
    temperature: Math.round(temperature),
    condition: describeWeatherCode(code),
    rainChance: rainChanceValues.length ? Math.max(...rainChanceValues) : null,
    hailForecast: hourlyCodes.some((value) => value === 96 || value === 99),
  };
}

function describeWeatherCode(code: number): string {
  if (code === 0) return "despejado";
  if (code <= 2) return "parcialmente nublado";
  if (code === 3) return "nublado";
  if (code === 45 || code === 48) return "con niebla";
  if (code >= 51 && code <= 57) return "con llovizna";
  if (code >= 61 && code <= 67) return "con lluvia";
  if (code >= 71 && code <= 86) return "con nieve o chaparrones";
  if (code === 95 || code === 97) return "con tormenta";
  if (code === 96 || code === 99) return "con tormenta y granizo pronosticado";
  return "con condiciones variables";
}

function formatRosarioDateTime(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: WEATHER_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatRosarioTime(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: WEATHER_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatRosarioDateTimeInput(value: Date): {
  date: string;
  time: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WEATHER_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "00";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

function formatArs(amountMinor: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(amountMinor / 100);
}

function formatMapsDistance(distanceMeters: number): string {
  return distanceMeters < 1_000
    ? `${Math.round(distanceMeters)} m`
    : `${(distanceMeters / 1_000).toFixed(1)} km`;
}

function formatMapsDuration(durationSeconds: number): string {
  const minutes = Math.max(1, Math.round(durationSeconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
}

function isDemoPaymentMethod(value: unknown): value is DemoPaymentMethod {
  if (typeof value !== "object" || value === null) return false;
  const method = value as Partial<DemoPaymentMethod>;
  return (
    typeof method.id === "string" &&
    typeof method.alias === "string" &&
    typeof method.cardholder === "string" &&
    typeof method.brand === "string" &&
    typeof method.lastFour === "string" &&
    typeof method.expirationMonth === "number" &&
    typeof method.expirationYear === "number" &&
    typeof method.isDefault === "boolean"
  );
}

function isInformationalPlace(option: ParkingOption): boolean {
  return (
    option.kind !== "private_space" &&
    (Boolean(option.osmElement) || option.listingMode === "informational")
  );
}

function cleanWakeWord(transcript: string): string {
  return transcript
    .replace(/^(?:(?:hola|ey|hey|che)\s+)?co[\s-]?pilot(?:o)?[\s,:;.!¿?]*/i, "")
    .trim();
}

function hasNamedPlaceQuery(message: string): boolean {
  const words = normalizeDestinationQuery(message)
    .split(/\s+/)
    .filter(Boolean)
    .filter(
      (word) =>
        !new Set([
          "el",
          "la",
          "los",
          "las",
          "un",
          "una",
          "a",
          "al",
          "de",
          "del",
          "en",
          "por",
          "para",
          "como",
          "esta",
          "hace",
          "hay",
          "va",
          "estar",
          "clima",
          "tiempo",
          "lluvia",
          "llover",
          "llueve",
          "granizo",
          "temperatura",
          "pronostico",
          "cerca",
          "destino",
          "hoy",
          "ahora",
          "manana",
          "quiero",
          "ir",
          "voy",
          "llevame",
          "mejor",
          "conviene",
          "barato",
          "barata",
          "economico",
          "economica",
          "estacionamiento",
          "estacionamientos",
          "garage",
          "garages",
          "cochera",
          "cocheras",
          "estacionar",
          "buscar",
          "buscame",
          "donde",
          "mas",
          "proximo",
          "cercano",
          "cercana",
          "vamos",
          "esa",
          "ese",
          "opcion",
          "opciones",
          "ruta",
          "navegar",
          "abrir",
          "mapa",
          "caminar",
          "camino",
          "menos",
          "minutos",
          "mi",
          "ubicacion",
          "desde",
          "vos",
          "parking",
          "parkings",
        ]).has(word),
    );
  return words.length > 0;
}

function extractGoogleSearchQuery(message: string): string {
  const contextualMatch = message.match(
    /\b(?:cerca de la|cerca del|cerca de|cercano a|cercana a|pr[oó]ximo a|pr[oó]xima a|en)\s+(.+)$/i,
  );
  if (contextualMatch?.[1]) {
    return contextualMatch[1]
      .replace(/^(?:el|la|los|las|del|de la)\s+/i, "")
      .replace(
        /\b(?:para estacionar|para buscar estacionamiento|y estacionar)\b.*$/i,
        "",
      )
      .replace(/[?.!,;]+$/g, "")
      .trim();
  }
  return message
    .replace(
      /^(?:(?:hola|buenos d[ií]as|buenas tardes|buenas noches)[,\s!]+)+/i,
      "",
    )
    .replace(
      /^(?:(?:che|por favor)\s+)?(?:quiero|voy|necesito|buscame|busca|buscar|encontrame|encontrar|llevame|ir)\s+/i,
      "",
    )
    .replace(/^(?:(?:ir|a|al|un|una|el|la)\s+)+/i, "")
    .replace(/\b(?:estacionamientos?|cocheras?|garages?|parking)\b.*$/i, "")
    .replace(/[?.!,;]+$/g, "")
    .trim();
}

function normalizeCopilotIntent(message: string): string {
  return message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-AR");
}

function shouldFocusNearestParking(message: string): boolean {
  const normalized = normalizeCopilotIntent(message);
  return /\b(?:mas\s+(?:cerca|cercano|cercana|proximo|proxima)|llevame|vamos\s+con\s+(?:esa|ese|el|la)|ir\s+con\s+(?:esa|ese|el|la))\b/.test(
    normalized,
  );
}

function hasElevatedRouteTraffic(info: MapRouteInfo | null): boolean {
  const delaySeconds = info?.trafficDelaySeconds;
  const staticSeconds = info?.staticDurationSeconds;
  return (
    info?.status === "ready" &&
    delaySeconds != null &&
    staticSeconds != null &&
    delaySeconds >= Math.max(120, staticSeconds * 0.2)
  );
}

interface FrequentDestination {
  destination: Destination;
  activityCount: number;
  latestActivityAt: string;
}

function rankRecentDestinations(
  movements: readonly AccountMovement[],
): FrequentDestination[] {
  const counts = new Map<string, FrequentDestination>();

  for (const movement of movements) {
    let destinationId: string | undefined;
    const details = movement.details;

    if (movement.kind === "copilot_conversation") {
      const context = details.context;
      if (typeof context === "object" && context !== null) {
        const contextRecord = context as Record<string, unknown>;
        if (
          contextRecord.hostMode !== true &&
          typeof contextRecord.destinationId === "string"
        ) {
          destinationId = contextRecord.destinationId;
        }
      }
    } else if (movement.kind === "parked_location") {
      destinationId =
        typeof details.destinationId === "string"
          ? details.destinationId
          : undefined;
    } else if (movement.kind === "garage_visit") {
      const spaceId =
        typeof details.spaceId === "string" ? details.spaceId : "";
      destinationId = parkingOptions.find(
        (option) => option.id === spaceId,
      )?.destinationId;
    }

    if (!destinationId) continue;
    const destination = destinations.find((item) => item.id === destinationId);
    if (!destination) continue;

    const current = counts.get(destinationId);
    counts.set(destinationId, {
      destination,
      activityCount: (current?.activityCount ?? 0) + 1,
      latestActivityAt:
        !current || movement.createdAt > current.latestActivityAt
          ? movement.createdAt
          : current.latestActivityAt,
    });
  }

  return [...counts.values()]
    .sort(
      (left, right) =>
        right.activityCount - left.activityCount ||
        right.latestActivityAt.localeCompare(left.latestActivityAt),
    )
    .slice(0, 2);
}

export function CopilotScreen({
  navigation,
  route,
}: RootStackScreenProps<"Copilot">) {
  const screenIsFocused = useIsFocused();
  const screenIsFocusedRef = useRef(screenIsFocused);
  screenIsFocusedRef.current = screenIsFocused;
  const {
    darkMode,
    activeExperience,
    hostAccountActive,
    deviceLocation,
    requestDeviceLocation,
    setLocationTrackingActive,
  } = useAppExperience();
  const { session } = useAuth();
  const conversationId = useRef(
    route.params?.resumeConversationId ??
      `copilot-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  );
  const [messageText, setMessageText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null,
  );
  const [preferredSpanishVoice, setPreferredSpanishVoice] = useState<string>();
  const [briefVoiceReplies, setBriefVoiceReplies] = useState(true);
  const voiceModeRef = useRef(false);
  const listeningRef = useRef(false);
  const recognitionStartingRef = useRef(false);
  const responsePendingRef = useRef(false);
  const autoSpeakResponseRef = useRef(false);
  const permissionRequestingRef = useRef(false);
  const mountedRef = useRef(true);
  const recognitionSessionRef = useRef(false);
  const recognitionStopWaiterRef = useRef<(() => void) | null>(null);
  const recognitionStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const speechRequestRef = useRef(0);
  const waitForRecognitionToStopRef = useRef<() => Promise<void>>(
    async () => {},
  );
  const speakMessageRef = useRef<
    (message: Message, resumeListening: boolean) => void
  >(() => {});
  const lastAutoSpokenRef = useRef<string | null>(null);
  const latestTranscriptRef = useRef("");
  const recognitionLanguageRef = useRef("es-AR");
  const relistenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const finalResultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const startRecognitionRef = useRef<() => void>(() => {});
  const scheduleRecognitionRef = useRef<() => void>(() => {});
  const handleVoiceTranscriptRef = useRef<(text: string) => void>(() => {});
  const resumeVoiceModeRef = useRef<() => void>(() => {});
  const voiceActivity = isListening
    ? "listening"
    : speakingMessageId
      ? "speaking"
      : voiceMode || isStarting
        ? "thinking"
        : "idle";
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hola, soy Copilot de Izipark. Te ayudo con estacionamientos, estadías y garages según lo que necesites. ¿Qué estás buscando?",
      createdAt: new Date().toISOString(),
    },
  ]);

  waitForRecognitionToStopRef.current = () => {
    if (!recognitionSessionRef.current && !recognitionStartingRef.current) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (recognitionStopTimerRef.current)
          clearTimeout(recognitionStopTimerRef.current);
        recognitionStopTimerRef.current = null;
        recognitionStopWaiterRef.current = null;
        // Android can emit `end` just before its audio session is released.
        // Give it a short quiet gap before starting Text-to-Speech.
        setTimeout(resolve, 250);
      };
      recognitionStopWaiterRef.current = finish;
      recognitionStopTimerRef.current = setTimeout(() => {
        // Never start TTS while a stuck recognizer may still own the input
        // audio session. Abort it and let Android release the route first.
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // The native recognizer may already have stopped.
        }
        recognitionSessionRef.current = false;
        recognitionStartingRef.current = false;
        finish();
      }, 2500);
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // The native recognizer may already have stopped.
        }
        recognitionSessionRef.current = false;
        recognitionStartingRef.current = false;
        finish();
      }
    });
  };

  speakMessageRef.current = (message, resumeListening) => {
    const requestId = ++speechRequestRef.current;
    void (async () => {
      try {
        await Speech.stop();
      } catch {
        // No había una reproducción activa.
      }
      await waitForRecognitionToStopRef.current();
      if (!mountedRef.current || requestId !== speechRequestRef.current) return;
      if (resumeListening && !voiceModeRef.current) return;
      setSpeakingMessageId(message.id);
      try {
        Speech.speak(message.content, {
          language: "es-AR",
          rate: 0.9,
          pitch: 1,
          volume: COPILOT_SPEECH_VOLUME,
          ...(preferredSpanishVoice ? { voice: preferredSpanishVoice } : {}),
          onDone: () => {
            if (requestId !== speechRequestRef.current) return;
            setSpeakingMessageId(null);
            if (resumeListening) resumeVoiceModeRef.current();
          },
          onStopped: () => {
            if (requestId !== speechRequestRef.current) return;
            setSpeakingMessageId(null);
            if (resumeListening) resumeVoiceModeRef.current();
          },
          onError: () => {
            if (requestId !== speechRequestRef.current) return;
            setSpeakingMessageId(null);
            setNotice(
              "No pude reproducir la respuesta. Podés volver a tocar el micrófono o seguir por escrito.",
            );
            if (resumeListening) resumeVoiceModeRef.current();
          },
        });
      } catch {
        if (requestId !== speechRequestRef.current) return;
        setSpeakingMessageId(null);
        setNotice(
          "No pude reproducir la respuesta. Podés volver a tocar el micrófono o seguir por escrito.",
        );
        if (resumeListening) resumeVoiceModeRef.current();
      }
    })();
  };
  const [extraOptions, setExtraOptions] = useState<ParkingOption[]>([]);
  const [hostSpots, setHostSpots] = useState<DemoHostSpot[]>([]);
  const [hostSpotsLoading, setHostSpotsLoading] = useState(false);
  const [frequentDestinations, setFrequentDestinations] = useState<
    FrequentDestination[]
  >([]);
  const hostMode = activeExperience === "host" && hostAccountActive;
  const [activeDestination, setActiveDestination] =
    useState<Destination | null>(null);
  const [activeResults, setActiveResults] = useState<ParkingOption[]>([]);
  const [focusedOptionId, setFocusedOptionId] = useState<string | null>(null);
  const [mapRouteInfo, setMapRouteInfo] = useState<MapRouteInfo | null>(null);
  const conversationScrollRef = useRef<ScrollView | null>(null);
  const mapSectionOffsetRef = useRef(0);
  const focusRecommendationOnMap = useCallback((optionId: string) => {
    setFocusedOptionId(optionId);
    requestAnimationFrame(() => {
      conversationScrollRef.current?.scrollTo({
        y: Math.max(0, mapSectionOffsetRef.current - 12),
        animated: true,
      });
    });
  }, []);
  const mapSearchRequestRef = useRef<{
    controller: AbortController;
    messageId: string;
  } | null>(null);
  const mapDestinationRequestVersionRef = useRef(0);
  const [activeStay, setActiveStay] = useState<DemoStaySummary | null>(null);
  const [stayPaymentMethods, setStayPaymentMethods] = useState<
    DemoPaymentMethod[]
  >([]);
  const [selectedStayPaymentMethodId, setSelectedStayPaymentMethodId] =
    useState("");
  const [extensionEditorVisible, setExtensionEditorVisible] = useState(false);
  const [extensionEndDate, setExtensionEndDate] = useState("");
  const [extensionEndTime, setExtensionEndTime] = useState("");
  const [extensionQuote, setExtensionQuote] =
    useState<DemoExtensionQuoteResponse | null>(null);
  const [extensionBusy, setExtensionBusy] = useState(false);
  const [extensionError, setExtensionError] = useState("");
  const [savingParkedLocationId, setSavingParkedLocationId] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const initialDestinationHandledRef = useRef(false);
  const initialPromptHandledRef = useRef("");
  const resumeConversationHandledRef = useRef("");
  const autoStartVoiceHandledRef = useRef(false);
  const autoStartExtensionHandledRef = useRef(false);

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

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(COPILOT_VOICE_PREFERENCE_KEY)
      .then((stored) => {
        if (active && stored !== null) setBriefVoiceReplies(stored === "brief");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () => () => {
      mapSearchRequestRef.current?.controller.abort();
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      if (!hostAccountActive || !session?.user.id) {
        setHostSpots([]);
        setHostSpotsLoading(false);
        return undefined;
      }
      let active = true;
      setHostSpotsLoading(true);
      void loadDemoHostSpots()
        .then((spots) => {
          if (active) {
            setHostSpots(
              spots.filter(
                (spot) =>
                  spot.ownerId === session.user.id && spot.source === "host",
              ),
            );
          }
        })
        .catch(() => {
          if (active) setHostSpots([]);
        })
        .finally(() => {
          if (active) setHostSpotsLoading(false);
        });
      return () => {
        active = false;
      };
    }, [hostAccountActive, session?.user.id]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!session?.access_token) {
        setFrequentDestinations([]);
        return undefined;
      }

      let active = true;
      void loadAccountMovements(session.access_token)
        .then(({ movements }) => {
          if (active)
            setFrequentDestinations(rankRecentDestinations(movements));
        })
        .catch(() => {
          if (active) setFrequentDestinations([]);
        });

      return () => {
        active = false;
      };
    }, [session?.access_token]),
  );

  useSpeechRecognitionEvent("start", () => {
    if (!screenIsFocusedRef.current) return;
    recognitionSessionRef.current = true;
    recognitionStartingRef.current = false;
    setIsStarting(false);
    if (recognitionStartTimerRef.current)
      clearTimeout(recognitionStartTimerRef.current);
    recognitionStartTimerRef.current = null;
    if (relistenTimerRef.current) clearTimeout(relistenTimerRef.current);
    relistenTimerRef.current = null;
    listeningRef.current = true;
    latestTranscriptRef.current = "";
    setIsListening(true);
    setNotice("");
  });
  useSpeechRecognitionEvent("end", () => {
    if (!screenIsFocusedRef.current) return;
    recognitionSessionRef.current = false;
    recognitionStopWaiterRef.current?.();
    recognitionStartingRef.current = false;
    setIsStarting(false);
    if (recognitionStartTimerRef.current)
      clearTimeout(recognitionStartTimerRef.current);
    recognitionStartTimerRef.current = null;
    listeningRef.current = false;
    setIsListening(false);
    if (voiceModeRef.current && !responsePendingRef.current) {
      if (finalResultTimerRef.current)
        clearTimeout(finalResultTimerRef.current);
      finalResultTimerRef.current = setTimeout(() => {
        finalResultTimerRef.current = null;
        if (!voiceModeRef.current || responsePendingRef.current) return;
        const lastTranscript = latestTranscriptRef.current.trim();
        if (lastTranscript) {
          responsePendingRef.current = true;
          autoSpeakResponseRef.current = true;
          latestTranscriptRef.current = "";
          setMessageText("");
          voiceModeRef.current = false;
          setVoiceMode(false);
          handleVoiceTranscriptRef.current(
            cleanWakeWord(lastTranscript) || "Copilot",
          );
        } else {
          voiceModeRef.current = false;
          responsePendingRef.current = false;
          setVoiceMode(false);
          setNotice(
            "No llegué a oírte. Tocá el micrófono para volver a intentar.",
          );
        }
      }, 450);
    }
  });
  useSpeechRecognitionEvent("result", (event) => {
    if (!screenIsFocusedRef.current) return;
    // Android returns ranked alternatives in `results`; they are competing
    // transcriptions of the same utterance, not consecutive speech segments.
    // Joining them duplicated phrases such as “quiero ir al Alto Rosario”.
    const transcript = event.results[0]?.transcript?.trim() ?? "";
    if (transcript) {
      latestTranscriptRef.current = transcript;
      setMessageText(transcript);
      if (
        event.isFinal &&
        voiceModeRef.current &&
        !responsePendingRef.current
      ) {
        if (finalResultTimerRef.current)
          clearTimeout(finalResultTimerRef.current);
        finalResultTimerRef.current = null;
        const cleaned = cleanWakeWord(transcript);
        responsePendingRef.current = true;
        autoSpeakResponseRef.current = true;
        latestTranscriptRef.current = "";
        voiceModeRef.current = false;
        setVoiceMode(false);
        recognitionStartingRef.current = false;
        listeningRef.current = false;
        setIsListening(false);
        if (relistenTimerRef.current) clearTimeout(relistenTimerRef.current);
        relistenTimerRef.current = null;
        setMessageText("");
        handleVoiceTranscriptRef.current(cleaned || "Copilot");
        try {
          ExpoSpeechRecognitionModule.stop();
        } catch {
          // El reconocimiento puede haber terminado por sí solo.
        }
      }
    }
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (!screenIsFocusedRef.current) return;
    recognitionSessionRef.current = false;
    recognitionStopWaiterRef.current?.();
    recognitionStartingRef.current = false;
    setIsStarting(false);
    if (recognitionStartTimerRef.current)
      clearTimeout(recognitionStartTimerRef.current);
    recognitionStartTimerRef.current = null;
    listeningRef.current = false;
    setIsListening(false);
    if (event.error === "aborted" && !voiceModeRef.current) return;
    if (
      event.error === "not-allowed" ||
      event.error === "service-not-allowed"
    ) {
      voiceModeRef.current = false;
      setVoiceMode(false);
      responsePendingRef.current = false;
      setNotice(
        event.error === "not-allowed"
          ? "Falta permiso para usar el micrófono o el reconocimiento de voz. Podés seguir escribiendo."
          : "El servicio de voz no está disponible. Podés seguir escribiendo.",
      );
    } else if (event.error === "language-not-supported") {
      if (recognitionLanguageRef.current === "es-AR") {
        recognitionLanguageRef.current = "es-ES";
        setNotice("El servicio no admite es-AR; pruebo con español general…");
        if (voiceModeRef.current && !responsePendingRef.current) {
          scheduleRecognitionRef.current();
        }
      } else {
        voiceModeRef.current = false;
        setVoiceMode(false);
        responsePendingRef.current = false;
        setNotice(
          "El dispositivo no tiene reconocimiento en español disponible. Revisá los servicios de voz de Android.",
        );
      }
    } else if (
      event.error === "no-speech" ||
      event.error === "speech-timeout"
    ) {
      voiceModeRef.current = false;
      responsePendingRef.current = false;
      setVoiceMode(false);
      setNotice(
        "No llegué a oírte. Revisá el volumen del micrófono y tocá el botón para volver a intentar.",
      );
    } else if (event.error !== "aborted") {
      const message =
        event.error === "audio-capture"
          ? "Android no pudo acceder al micrófono. Revisá el permiso y que otra app no lo esté usando."
          : event.error === "network"
            ? "El reconocimiento de voz no pudo conectarse. Revisá la conexión a internet."
            : event.error === "busy"
              ? "El servicio de voz está ocupado. Esperá un momento y tocá el micrófono para volver a intentar."
              : "La escucha tuvo un problema. Revisá el micrófono y tocá el botón para volver a intentar.";
      voiceModeRef.current = false;
      responsePendingRef.current = false;
      setVoiceMode(false);
      setNotice(message);
    }
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      speechRequestRef.current += 1;
      voiceModeRef.current = false;
      recognitionStartingRef.current = false;
      if (relistenTimerRef.current) clearTimeout(relistenTimerRef.current);
      if (recognitionStartTimerRef.current)
        clearTimeout(recognitionStartTimerRef.current);
      if (finalResultTimerRef.current)
        clearTimeout(finalResultTimerRef.current);
      if (recognitionStopTimerRef.current)
        clearTimeout(recognitionStopTimerRef.current);
      recognitionStopWaiterRef.current?.();
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // El módulo puede no tener una sesión activa al salir de la pantalla.
      }
      void Speech.stop();
    };
  }, []);

  startRecognitionRef.current = () => {
    if (
      !mountedRef.current ||
      !voiceModeRef.current ||
      listeningRef.current ||
      recognitionStartingRef.current ||
      responsePendingRef.current
    ) {
      return;
    }
    try {
      recognitionStartingRef.current = true;
      setIsStarting(true);
      if (recognitionStartTimerRef.current)
        clearTimeout(recognitionStartTimerRef.current);
      recognitionStartTimerRef.current = setTimeout(() => {
        recognitionStartTimerRef.current = null;
        if (!recognitionStartingRef.current || !voiceModeRef.current) return;
        recognitionStartingRef.current = false;
        voiceModeRef.current = false;
        responsePendingRef.current = false;
        setVoiceMode(false);
        setIsStarting(false);
        setNotice(
          "Android no inició el micrófono. Revisá el permiso de Izipark y el servicio de reconocimiento de voz.",
        );
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // La sesión puede no haberse iniciado.
        }
      }, 7000);
      ExpoSpeechRecognitionModule.start({
        lang: recognitionLanguageRef.current,
        interimResults: true,
        continuous: false,
        recordingOptions: { persist: false },
      });
    } catch {
      recognitionStartingRef.current = false;
      setIsStarting(false);
      if (recognitionStartTimerRef.current)
        clearTimeout(recognitionStartTimerRef.current);
      recognitionStartTimerRef.current = null;
      voiceModeRef.current = false;
      setVoiceMode(false);
      listeningRef.current = false;
      setIsListening(false);
      setNotice("No se pudo iniciar la escucha. Podés continuar por escrito.");
    }
  };

  scheduleRecognitionRef.current = () => {
    if (!voiceModeRef.current || responsePendingRef.current) return;
    if (relistenTimerRef.current) clearTimeout(relistenTimerRef.current);
    relistenTimerRef.current = setTimeout(() => {
      relistenTimerRef.current = null;
      startRecognitionRef.current();
    }, 850);
  };

  resumeVoiceModeRef.current = () => {
    if (!voiceModeRef.current) return;
    responsePendingRef.current = false;
    autoSpeakResponseRef.current = false;
    scheduleRecognitionRef.current();
  };

  const stopVoiceMode = () => {
    speechRequestRef.current += 1;
    voiceModeRef.current = false;
    recognitionStartingRef.current = false;
    responsePendingRef.current = false;
    autoSpeakResponseRef.current = false;
    setVoiceMode(false);
    setIsStarting(false);
    listeningRef.current = false;
    setIsListening(false);
    if (relistenTimerRef.current) clearTimeout(relistenTimerRef.current);
    if (recognitionStartTimerRef.current)
      clearTimeout(recognitionStartTimerRef.current);
    relistenTimerRef.current = null;
    recognitionStartTimerRef.current = null;
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // No hay una captura activa.
    }
    void Speech.stop();
    setSpeakingMessageId(null);
  };

  const startVoiceMode = async () => {
    if (responsePendingRef.current || autoSpeakResponseRef.current) {
      setNotice(
        "Esperá la respuesta actual antes de iniciar otra consulta por voz.",
      );
      return;
    }
    if (voiceModeRef.current) {
      stopVoiceMode();
      return;
    }
    if (permissionRequestingRef.current) return;
    setNotice("");
    setMessageText("");
    setNotice("Activando el micrófono…");
    permissionRequestingRef.current = true;
    setIsStarting(true);
    speechRequestRef.current += 1;
    try {
      await Speech.stop();
    } catch {
      // No había una reproducción activa.
    }
    setSpeakingMessageId(null);
    recognitionLanguageRef.current = "es-AR";
    try {
      let permission =
        await ExpoSpeechRecognitionModule.getMicrophonePermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        permission =
          await ExpoSpeechRecognitionModule.requestMicrophonePermissionsAsync();
      }
      permissionRequestingRef.current = false;
      if (!mountedRef.current) return;
      if (!permission.granted) {
        setIsStarting(false);
        setNotice(
          "Sin permiso de voz no puedo escucharte. Podés seguir usando el chat escrito.",
        );
        if (!permission.canAskAgain) {
          Alert.alert(
            "Activá el micrófono",
            "Android ya no puede volver a mostrar el permiso. Habilitá el micrófono para Izipark en Ajustes y volvé a Copilot.",
            [
              { text: "Ahora no", style: "cancel" },
              {
                text: "Abrir Ajustes",
                onPress: () => {
                  void Linking.openSettings().catch(() => {
                    setNotice(
                      "Abrí Ajustes de Android y habilitá el micrófono para Izipark.",
                    );
                  });
                },
              },
            ],
          );
        }
        return;
      }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setIsStarting(false);
        setNotice(
          "El micrófono está habilitado, pero Android no encuentra un servicio de reconocimiento de voz. Activá el servicio de voz de Google en el emulador o dispositivo.",
        );
        return;
      }
      setIsStarting(false);
      recognitionStartingRef.current = false;
      voiceModeRef.current = true;
      responsePendingRef.current = false;
      setVoiceMode(true);
      setNotice("Iniciando el micrófono…");
      startRecognitionRef.current();
    } catch {
      permissionRequestingRef.current = false;
      if (!mountedRef.current) return;
      setIsStarting(false);
      recognitionStartingRef.current = false;
      voiceModeRef.current = false;
      responsePendingRef.current = false;
      setVoiceMode(false);
      setNotice(
        "No se pudo activar el reconocimiento de voz. Podés continuar por escrito.",
      );
    }
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getAndroidSpanishVoices()
        .then((spanishVoices) =>
          AsyncStorage.getItem(COPILOT_SPEECH_VOICE_KEY).then((savedId) => {
            if (!active) return;
            const selectedVoice =
              spanishVoices.find((voice) => voice.identifier === savedId) ??
              getDefaultAndroidSpanishVoice(spanishVoices);
            setPreferredSpanishVoice(selectedVoice?.identifier);
          }),
        )
        .catch(() => {
          // Se mantiene la voz española predeterminada si Android no informa voces.
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const toggleSpokenReply = (message: Message) => {
    if (speakingMessageId === message.id) {
      speechRequestRef.current += 1;
      void Speech.stop();
      setSpeakingMessageId(null);
      return;
    }
    speakMessageRef.current(message, voiceModeRef.current);
  };

  useEffect(() => {
    if (!autoSpeakResponseRef.current) return;
    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => message.role === "user");
    const reply = [...messages]
      .reverse()
      .find((message) => message.role === "assistant");
    if (
      !reply ||
      reply.id === "welcome" ||
      !lastUserMessage ||
      Date.parse(reply.createdAt) < Date.parse(lastUserMessage.createdAt) ||
      /^(?:Estoy pensando|Consultando|Buscando|Cargando|Calculando|Actualizando)/i.test(
        reply.content,
      )
    ) {
      return;
    }
    const key = `${reply.id}:${reply.content}`;
    if (lastAutoSpokenRef.current === key) return;
    lastAutoSpokenRef.current = key;
    autoSpeakResponseRef.current = false;
    responsePendingRef.current = false;
    speakMessageRef.current(
      {
        ...reply,
        content: briefVoiceReplies
          ? makeBriefVoiceReply(reply.content)
          : reply.content,
      },
      false,
    );
  }, [messages, preferredSpanishVoice, briefVoiceReplies]);

  useEffect(() => {
    let active = true;
    void Promise.all([loadApprovedHostCatalog(), loadDemoHostSpots()])
      .then(([catalog, savedSpots]) => {
        if (!active) return;
        const localApproved = savedSpots
          .filter(
            (spot) => spot.status === "approved" && spot.storage !== "supabase",
          )
          .flatMap((spot) => {
            const option = toParkingOption(spot);
            return option ? [option] : [];
          });
        const seen = new Set<string>();
        setExtraOptions(
          [...catalog, ...localApproved].filter((option) => {
            if (seen.has(option.id)) return false;
            seen.add(option.id);
            return true;
          }),
        );
      })
      .catch(() => {
        // La búsqueda con fixtures sigue disponible si el catálogo no responde.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const accessToken = session?.access_token;
    if (!accessToken || !apiUrl) {
      setActiveStay(null);
      setStayPaymentMethods([]);
      setSelectedStayPaymentMethodId("");
      return () => {
        active = false;
      };
    }
    void Promise.all([
      fetch(`${apiUrl}/v1/demo-bookings/current`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }).then(async (response) => {
        if (!response.ok) throw new Error("No pudimos consultar la estadía.");
        return (await response.json()) as { stay: DemoStaySummary | null };
      }),
      AsyncStorage.getItem(`izipark:demo-payment-methods:${session.user.id}`),
    ])
      .then(([bookingBody, methodsValue]) => {
        if (!active) return;
        const stay =
          route.params?.stayId &&
          bookingBody.stay?.bookingId !== route.params.stayId
            ? null
            : bookingBody.stay;
        setActiveStay(stay);
        const parsed: unknown = methodsValue ? JSON.parse(methodsValue) : [];
        const methods = Array.isArray(parsed)
          ? parsed.filter(isDemoPaymentMethod)
          : [];
        setStayPaymentMethods(methods);
        setSelectedStayPaymentMethodId(
          methods.find((method) => method.isDefault)?.id ??
            methods[0]?.id ??
            "",
        );
      })
      .catch(() => {
        if (active) {
          setActiveStay(null);
          setExtensionError(
            "No pude recuperar la estadía activa. Volvé a la pantalla principal e intentá otra vez.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [route.params?.stayId, session?.access_token, session?.user.id]);

  const availableOptions = useMemo(() => {
    const seen = new Set(parkingOptions.map((option) => option.id));
    return [
      ...parkingOptions,
      ...extraOptions.filter((option) => !seen.has(option.id)),
    ];
  }, [extraOptions]);
  const optionsById = useMemo(
    () => new Map(availableOptions.map((option) => [option.id, option])),
    [availableOptions],
  );

  const appendAssistant = (
    content: string,
    optionIds?: string[],
    officialAlertLink = false,
    navigationOptionId?: string,
    bookingOptionId?: string,
    hostTask?: Message["hostTask"],
  ) => {
    const nextMessage: Message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "assistant",
      content,
      createdAt: new Date().toISOString(),
      ...(optionIds?.length ? { optionIds } : {}),
      ...(officialAlertLink ? { officialAlertLink: true } : {}),
      ...(navigationOptionId ? { navigationOptionId } : {}),
      ...(bookingOptionId ? { bookingOptionId } : {}),
      ...(hostTask ? { hostTask } : {}),
    };
    setMessages((current) => [...current, nextMessage]);
    setNotice("");
  };

  useEffect(() => {
    const resumeId = route.params?.resumeConversationId;
    if (!resumeId || resumeConversationHandledRef.current === resumeId) return;
    resumeConversationHandledRef.current = resumeId;
    conversationId.current = resumeId;

    const destination = destinations.find(
      (item) => item.id === route.params?.resumeDestinationId,
    );
    const resumedResults = destination
      ? searchParking(destination.name, destinations, availableOptions)
      : [];
    if (destination) {
      setActiveDestination(destination);
      setActiveResults(resumedResults);
    }
    const restoredMessages: Message[] = (
      route.params?.resumeMessages ?? []
    ).map((message, index) => ({
      id: `resumed-${resumeId}-${index}`,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt,
      ...(message.optionIds?.length ? { optionIds: message.optionIds } : {}),
      ...(message.hostTask ? { hostTask: message.hostTask } : {}),
    }));
    const resumedNotice: Message = {
      id: `resumed-context-${resumeId}`,
      role: "assistant",
      content: destination
        ? `Retomamos tu viaje hacia ${destination.name}. Las opciones que aparecen ahora se vuelven a consultar; los mensajes anteriores son historial y no confirman disponibilidad ni precios actuales.`
        : "Retomamos esta conversación. Los mensajes anteriores son historial; antes de decidir algo, vuelvo a consultar los datos actuales.",
      createdAt: new Date().toISOString(),
      ...(resumedResults.length
        ? { optionIds: resumedResults.map((option) => option.id) }
        : {}),
    };
    setMessages([
      ...restoredMessages,
      ...(restoredMessages.length
        ? [resumedNotice]
        : [
            {
              id: "welcome",
              role: "assistant" as const,
              content:
                "Hola, soy Copilot. Retomamos tu conversación; contame qué necesitás.",
              createdAt: new Date().toISOString(),
            },
          ]),
    ]);
    navigation.setParams({
      resumeConversationId: undefined,
      resumeMessages: undefined,
      resumeDestinationId: undefined,
      resumeOptionIds: undefined,
    });
  }, [
    availableOptions,
    navigation,
    route.params?.resumeConversationId,
    route.params?.resumeDestinationId,
    route.params?.resumeMessages,
  ]);

  const resolveDestination = (value: string) => {
    const query = normalizeDestinationQuery(value);
    if (!query) return undefined;
    return destinations.find((destination) =>
      [destination.name, ...destination.searchTerms].some((alias) => {
        const normalizedAlias = normalizeDestinationQuery(alias);
        return (
          normalizedAlias.length >= 4 &&
          (query.includes(normalizedAlias) || normalizedAlias.includes(query))
        );
      }),
    );
  };

  const beginExtension = () => {
    if (!activeStay) return;
    const nextEnd = new Date(Date.parse(activeStay.endsAt) + 60 * 60 * 1000);
    const draft = formatRosarioDateTimeInput(nextEnd);
    setExtensionEndDate(draft.date);
    setExtensionEndTime(draft.time);
    setExtensionQuote(null);
    setExtensionError("");
    setExtensionEditorVisible(true);
  };

  const requestExtensionQuote = async () => {
    if (!activeStay || !session || !apiUrl) {
      setExtensionError("No hay una estadía activa conectada para cotizar.");
      return;
    }
    const proposedEnd = new Date(
      `${extensionEndDate}T${extensionEndTime}:00-03:00`,
    );
    if (
      !Number.isFinite(proposedEnd.getTime()) ||
      proposedEnd <= new Date(activeStay.endsAt)
    ) {
      setExtensionError(
        "La nueva salida debe ser posterior a la salida actual.",
      );
      return;
    }
    setExtensionBusy(true);
    setExtensionError("");
    setExtensionQuote(null);
    try {
      const response = await fetch(
        `${apiUrl}/v1/demo-bookings/${encodeURIComponent(activeStay.bookingId)}/extension-quote`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ endsAt: proposedEnd.toISOString() }),
        },
      );
      const body = (await response.json()) as
        DemoExtensionQuoteResponse | { error?: { message?: string } };
      if (!response.ok || !("quote" in body)) {
        throw new Error(
          ("error" in body ? body.error?.message : undefined) ??
            "No pudimos cotizar la extensión.",
        );
      }
      setExtensionQuote(body);
    } catch (caught) {
      setExtensionError(
        caught instanceof Error
          ? caught.message
          : "No pudimos conectar con la API para cotizar la extensión.",
      );
    } finally {
      setExtensionBusy(false);
    }
  };

  const refreshStayPaymentMethods = async () => {
    if (!session?.user.id) return;
    try {
      const stored = await AsyncStorage.getItem(
        `izipark:demo-payment-methods:${session.user.id}`,
      );
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      const methods = Array.isArray(parsed)
        ? parsed.filter(isDemoPaymentMethod)
        : [];
      setStayPaymentMethods(methods);
      setSelectedStayPaymentMethodId(
        methods.find((method) => method.isDefault)?.id ?? methods[0]?.id ?? "",
      );
    } catch {
      setExtensionError("No pude cargar las tarjetas de prueba guardadas.");
    }
  };

  const confirmExtension = async () => {
    if (!activeStay || !session || !apiUrl || !extensionQuote) return;
    if (!selectedStayPaymentMethodId) {
      setExtensionError(
        "Agregá o elegí una tarjeta de prueba en Mi cuenta para continuar.",
      );
      return;
    }
    setExtensionBusy(true);
    setExtensionError("");
    try {
      const response = await fetch(
        `${apiUrl}/v1/demo-bookings/${encodeURIComponent(activeStay.bookingId)}/extend`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            quoteId: extensionQuote.quote.quoteId,
            acceptedQuoteVersion: extensionQuote.quote.ruleVersion,
            paymentMethodId: selectedStayPaymentMethodId,
          }),
        },
      );
      const body = (await response.json()) as
        ConfirmDemoExtensionResponse | { error?: { message?: string } };
      if (!response.ok || !("endsAt" in body)) {
        throw new Error(
          ("error" in body ? body.error?.message : undefined) ??
            "No se pudo confirmar la extensión.",
        );
      }
      setActiveStay({ ...activeStay, endsAt: body.endsAt });
      setExtensionEditorVisible(false);
      setExtensionQuote(null);
      appendAssistant(
        `La extensión de prueba quedó aplicada. Tu nueva salida es ${formatRosarioTime(body.endsAt)}. La aprobación y el importe son simulados: no se realizó un cobro real y la disponibilidad del garage sigue sin verificarse.`,
      );
    } catch (caught) {
      setExtensionError(
        caught instanceof Error
          ? caught.message
          : "No pudimos confirmar la extensión.",
      );
    } finally {
      setExtensionBusy(false);
    }
  };

  const saveParkedLocation = async (option: ParkingOption) => {
    if (!session || !apiUrl) {
      Alert.alert(
        "Iniciá sesión para guardar",
        "La ubicación del auto se guarda en Movimientos durante un mes y solo queda asociada a tu cuenta.",
        [
          { text: "Ahora no", style: "cancel" },
          {
            text: "Iniciar sesión",
            onPress: () =>
              navigation.navigate("CustomerAccess", { mode: "sign-in" }),
          },
        ],
      );
      return;
    }
    if (!isInformationalPlace(option)) return;

    const destination = destinations.find(
      (item) => item.id === option.destinationId,
    );
    if (!destination) {
      setNotice("No pude asociar este lugar con un destino conocido.");
      return;
    }
    const request: SaveParkedLocationRequest = {
      spaceId: option.id,
      title: option.title,
      address: option.address,
      destinationId: destination.id,
      parkingKind: option.kind,
      source: option.osmElement ? "openstreetmap" : "approved_catalog",
      ...(option.osmElement ? { osmElement: option.osmElement } : {}),
    };

    setSavingParkedLocationId(option.id);
    setNotice("");
    try {
      const response = await fetch(`${apiUrl}/v1/copilot/parked-location`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
      });
      const body = (await response.json()) as
        SavedParkedLocationResponse | { error?: { message?: string } };
      if (!response.ok || !("location" in body) || !body.location) {
        throw new Error(
          ("error" in body ? body.error?.message : undefined) ??
            "No pudimos guardar este lugar.",
        );
      }
      appendAssistant(
        `Guardé que dejaste el auto cerca de ${body.location.title}, ${body.location.address}, como referencia informativa. Está en Movimientos durante un mes. No guardé coordenadas exactas ni datos del vehículo.`,
      );
    } catch (caught) {
      setNotice(
        caught instanceof Error
          ? caught.message
          : "No pudimos guardar este lugar en Movimientos.",
      );
    } finally {
      setSavingParkedLocationId("");
    }
  };

  const requestParkedLocationSave = (option: ParkingOption) => {
    Alert.alert(
      "¿Dejaste el auto acá?",
      `${option.title}\n${option.address}\n\nGuardaremos esta referencia informativa en Movimientos durante un mes, sin coordenadas exactas ni patente.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Guardar ubicación",
          onPress: () => void saveParkedLocation(option),
        },
      ],
    );
  };

  const askGemini = (question: string) => {
    if (!apiUrl) {
      appendAssistant(
        "No pude conectar con las respuestas abiertas de Copilot porque la API no está configurada. Puedo seguir ayudándote con las consultas guiadas de la app.",
      );
      return;
    }
    const requestVersion = mapDestinationRequestVersionRef.current;
    const placeholderId = `copilot-answer-${Date.now()}`;
    setMessages((current) => [
      ...current,
      {
        id: placeholderId,
        role: "assistant",
        content: "Estoy pensando tu consulta…",
        createdAt: new Date().toISOString(),
      },
    ]);
    const recentMessages = [
      ...messages.slice(-7).map(({ role, content }) => ({ role, content })),
      { role: "user" as const, content: question },
    ];
    void fetch(`${apiUrl}/v1/copilot/answer`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(session?.access_token
          ? { authorization: `Bearer ${session.access_token}` }
          : {}),
      },
      body: JSON.stringify({
        messages: recentMessages,
        context: {
          ...(activeDestination ? { destinationId: activeDestination.id } : {}),
          ...(activeDestination
            ? { destinationName: activeDestination.name }
            : {}),
          ...(activeResults.length
            ? {
                optionIds: activeResults
                  .slice(0, 20)
                  .map((option) => option.id),
              }
            : {}),
          hostMode,
          // Coordinates are used server-side only as Google Maps search bias.
          ...(deviceLocation ? { deviceLocation } : {}),
        },
      }),
    })
      .then(async (response) => {
        const body = (await response.json()) as
          CopilotAnswerResponse | { error?: { message?: string } };
        if (!response.ok || !("answer" in body)) {
          throw new Error(
            ("error" in body ? body.error?.message : undefined) ??
              "No pude obtener una respuesta. Probá de nuevo en un momento.",
          );
        }
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content: body.answer,
                  ...(requestVersion ===
                    mapDestinationRequestVersionRef.current &&
                  body.parkingSearch?.parking.length
                    ? {
                        optionIds: body.parkingSearch.parking.map((place) =>
                          place.source === "izipark_host"
                            ? place.placeId.replace(/^izipark:/, "")
                            : `google-place:${place.placeId}`,
                        ),
                      }
                    : {}),
                }
              : message,
          ),
        );
        if (
          body.parkingSearch &&
          requestVersion === mapDestinationRequestVersionRef.current
        ) {
          const { destination, parking } = body.parkingSearch;
          const mapsDestination: Destination = {
            id: `google-destination:${destination.placeId}`,
            name: destination.name,
            area: destination.address,
            searchTerms: [],
            latitude: destination.location.latitude,
            longitude: destination.location.longitude,
          };
          const mapsOptions = parking.map((place) =>
            toNearbyParkingOption(place, mapsDestination),
          );
          setActiveDestination(mapsDestination);
          setActiveResults(mapsOptions);
          // A new Google destination must never keep a selected marker from the previous search.
          setFocusedOptionId(
            shouldFocusNearestParking(question)
              ? (mapsOptions[0]?.id ?? null)
              : null,
          );
          setExtraOptions((current) => [
            ...current.filter(
              (option) =>
                !option.id.startsWith("google-place:") &&
                !option.id.startsWith("izipark:"),
            ),
            ...mapsOptions,
          ]);
        }
      })
      .catch((caught) => {
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content:
                    caught instanceof Error
                      ? caught.message
                      : "No pude conectarme con Copilot. Revisá la conexión e intentá otra vez.",
                }
              : message,
          ),
        );
      });
  };

  const searchGoogleDestination = (
    destination: Destination | string,
    userQuery = typeof destination === "string"
      ? destination
      : destination.name,
  ) => {
    const destinationName =
      typeof destination === "string" ? destination.trim() : destination.name;
    const query =
      typeof destination === "string"
        ? destinationName
        : destination.area
          ? `${destination.name}, ${destination.area}`
          : destination.name;
    if (!apiUrl) {
      appendAssistant(
        "No pude conectar con Google Maps para buscar ese destino. Probá de nuevo cuando la API esté disponible.",
      );
      return;
    }

    const requestVersion = mapDestinationRequestVersionRef.current;
    const controller = new AbortController();
    const placeholderId = `copilot-maps-${Date.now()}`;
    mapSearchRequestRef.current = { controller, messageId: placeholderId };
    setMapRouteInfo(null);
    setMessages((current) => [
      ...current,
      {
        id: placeholderId,
        role: "assistant",
        content: `Buscando estacionamientos cerca de ${destinationName} en Google Maps…`,
        createdAt: new Date().toISOString(),
      },
    ]);

    void (async () => {
      const sessionToken = createMapsSessionToken();
      const suggestions = await autocompleteMapsPlace(
        query,
        sessionToken,
        deviceLocation,
        controller.signal,
      );
      const suggestion = suggestions[0];
      if (!suggestion)
        throw new Error(
          `No pude ubicar ${destinationName} en Google Maps. Probá con una dirección más precisa.`,
        );
      const resolved = await resolveMapsPlace(
        suggestion.placeId,
        sessionToken,
        controller.signal,
      );
      const nearby = await findNearbyParking(
        resolved.location,
        controller.signal,
      );
      return { resolved, nearby };
    })()
      .then(({ resolved, nearby }) => {
        if (
          controller.signal.aborted ||
          requestVersion !== mapDestinationRequestVersionRef.current
        )
          return;
        const mapsDestination: Destination = {
          id: `google-destination:${resolved.placeId}`,
          name: resolved.name,
          area: resolved.address,
          searchTerms: [],
          latitude: resolved.location.latitude,
          longitude: resolved.location.longitude,
        };
        const places = [...(nearby.places ?? [])].sort(
          (left, right) =>
            (left.walkingDurationSeconds ?? Number.POSITIVE_INFINITY) -
            (right.walkingDurationSeconds ?? Number.POSITIVE_INFINITY),
        );
        const options = places.map((place) =>
          toNearbyParkingOption(place, mapsDestination),
        );
        const firstWalkingRouteMeasured =
          places[0]?.distanceSource === "walking_route";
        const focusFirst =
          shouldFocusNearestParking(userQuery) && firstWalkingRouteMeasured;
        setActiveDestination(mapsDestination);
        setActiveResults(options);
        setFocusedOptionId(focusFirst ? (options[0]?.id ?? null) : null);
        setExtraOptions((current) => [
          ...current.filter(
            (option) =>
              !option.id.startsWith("google-place:") &&
              !option.id.startsWith("izipark:"),
          ),
          ...options,
        ]);

        const responseText =
          options.length === 0
            ? `Google Maps ubicó ${resolved.name}, pero no devolvió estacionamientos cercanos en este radio. No hay cupos verificados.`
            : nearby.routeStatus === "unavailable"
              ? `Encontré ${options.length} opciones cerca de ${resolved.name}. Google no pudo medir las caminatas, así que las distancias se muestran en línea recta. Operación, precio y cupos no están confirmados.`
              : `Encontré ${options.length} opciones cerca de ${resolved.name}, ordenadas por tiempo a pie medido por Google Routes.${focusFirst ? ` Marqué ${options[0]?.title} porque es la caminata más corta de las opciones encontradas.` : ""} Google no confirma operación, precio ni cupos.`;
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content: responseText,
                  ...(options.length
                    ? { optionIds: options.map((option) => option.id) }
                    : {}),
                }
              : message,
          ),
        );
      })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          requestVersion !== mapDestinationRequestVersionRef.current
        )
          return;
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content:
                    error instanceof Error
                      ? error.message
                      : "No pude completar la búsqueda en Google Maps. Probá de nuevo.",
                }
              : message,
          ),
        );
      })
      .finally(() => {
        if (mapSearchRequestRef.current?.controller === controller)
          mapSearchRequestRef.current = null;
      });
  };

  const searchNearestParkingFromCurrentLocation = () => {
    if (!apiUrl) {
      appendAssistant(
        "No pude consultar Google Maps porque la API de Izipark no está disponible. Probá de nuevo cuando vuelva a conectarse.",
      );
      return;
    }

    const requestVersion = mapDestinationRequestVersionRef.current;
    const controller = new AbortController();
    const placeholderId = `copilot-nearest-${Date.now()}`;
    mapSearchRequestRef.current = { controller, messageId: placeholderId };
    setMapRouteInfo(null);
    setMessages((current) => [
      ...current,
      {
        id: placeholderId,
        role: "assistant",
        content: "Buscando estacionamientos cerca de tu ubicación…",
        createdAt: new Date().toISOString(),
      },
    ]);

    void (async () => {
      // Prefer the current context fix, but request one if Copilot opened before
      // Android had delivered a location. Never silently substitute Rosario.
      const location = deviceLocation ?? (await requestDeviceLocation());
      if (!location) {
        throw new Error(
          "Todavía no recibí tu ubicación. Activá el permiso de ubicación para Izipark y volvé a pedirme el estacionamiento más cercano.",
        );
      }
      const nearby = await findNearbyParking(location, controller.signal);
      const places = [...(nearby.places ?? [])].sort((left, right) => {
        if (
          left.walkingDistanceMeters != null &&
          right.walkingDistanceMeters != null
        ) {
          return left.walkingDistanceMeters - right.walkingDistanceMeters;
        }
        if (left.walkingDistanceMeters != null) return -1;
        if (right.walkingDistanceMeters != null) return 1;
        return (
          (left.straightLineDistanceMeters ?? Number.POSITIVE_INFINITY) -
          (right.straightLineDistanceMeters ?? Number.POSITIVE_INFINITY)
        );
      });
      const currentLocationDestination: Destination = {
        id: CURRENT_LOCATION_NEARBY_SEARCH_ID,
        name: "Tu ubicación actual",
        area: "Estacionamientos cerca de vos",
        searchTerms: [],
        latitude: location.latitude,
        longitude: location.longitude,
      };
      const options = places.map((place) =>
        toNearbyParkingOption(place, currentLocationDestination),
      );
      return { places, options, currentLocationDestination };
    })()
      .then(({ places, options, currentLocationDestination }) => {
        if (
          controller.signal.aborted ||
          requestVersion !== mapDestinationRequestVersionRef.current
        )
          return;

        setActiveDestination(currentLocationDestination);
        setActiveResults(options);
        setFocusedOptionId(options[0]?.id ?? null);
        setExtraOptions((current) => [
          ...current.filter(
            (option) =>
              !option.id.startsWith("google-place:") &&
              !option.id.startsWith("izipark:"),
          ),
          ...options,
        ]);

        const closest = places[0];
        let responseText: string;
        if (!closest) {
          responseText =
            "No encontré estacionamientos en el radio consultado alrededor de tu ubicación. Podés buscar una dirección o ampliar la zona moviendo el mapa.";
        } else {
          const hasMeasuredWalkingRoute =
            closest.distanceSource === "walking_route";
          const distance =
            closest.walkingDistanceMeters ?? closest.straightLineDistanceMeters;
          const distanceLabel =
            distance == null
              ? ""
              : distance < 1_000
                ? `${Math.round(distance)} m`
                : `${(distance / 1_000).toFixed(1)} km`;
          const proximity =
            hasMeasuredWalkingRoute && closest.walkingDurationSeconds != null
              ? `${Math.max(1, Math.round(closest.walkingDurationSeconds / 60))} min a pie${distanceLabel ? ` · ${distanceLabel}` : ""}`
              : hasMeasuredWalkingRoute && distanceLabel
                ? `${distanceLabel} a pie`
              : distanceLabel
                ? `${distanceLabel} en línea recta; Google no pudo medir el recorrido a pie`
                : "Google no pudo medir la distancia";
          responseText = hasMeasuredWalkingRoute
            ? `Encontré ${options.length} opciones cerca de vos. ${closest.name} tiene la menor distancia a pie entre las opciones encontradas (${proximity}). La marqué en el mapa y calculé la ruta en auto desde tu ubicación. Google no confirma precio ni cupos.`
            : `Encontré ${options.length} opciones cerca de vos. La más próxima en distancia recta es ${closest.name} (${proximity}). Google no pudo medir el recorrido a pie; precio, operación y cupos no están confirmados.`;
        }

        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content: responseText,
                  ...(options.length
                    ? { optionIds: options.map((option) => option.id) }
                    : {}),
                }
              : message,
          ),
        );
      })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          requestVersion !== mapDestinationRequestVersionRef.current
        )
          return;
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content:
                    error instanceof Error
                      ? error.message
                      : "No pude buscar estacionamientos cerca de tu ubicación. Probá de nuevo.",
                }
              : message,
          ),
        );
      })
      .finally(() => {
        if (mapSearchRequestRef.current?.controller === controller)
          mapSearchRequestRef.current = null;
      });
  };

  const answerDistanceToDestination = (target: Destination) => {
    if (!apiUrl) {
      appendAssistant(
        "No pude medir la distancia porque la API de rutas no está disponible. Probá de nuevo más tarde.",
      );
      return;
    }
    const requestVersion = mapDestinationRequestVersionRef.current;
    const controller = new AbortController();
    const placeholderId = `copilot-distance-${Date.now()}`;
    mapSearchRequestRef.current = { controller, messageId: placeholderId };
    setMessages((current) => [
      ...current,
      {
        id: placeholderId,
        role: "assistant",
        content: `Midiendo la ruta desde tu ubicación hasta ${target.name}…`,
        createdAt: new Date().toISOString(),
      },
    ]);

    void (async () => {
      const location = deviceLocation ?? (await requestDeviceLocation());
      if (!location) {
        throw new Error(
          "No recibí tu ubicación. Activá el permiso de ubicación de Izipark para medir la distancia desde donde estás.",
        );
      }
      return getMapsRoute(
        location,
        { latitude: target.latitude, longitude: target.longitude },
        controller.signal,
      );
    })()
      .then((route) => {
        if (
          controller.signal.aborted ||
          requestVersion !== mapDestinationRequestVersionRef.current
        )
          return;
        const trafficNote = route.trafficAware
          ? " Google Routes tuvo en cuenta el tránsito al calcular el tiempo."
          : " El tiempo es una estimación de ruta.";
        const reply = `Desde tu ubicación hasta ${target.name} hay ${formatMapsDistance(route.distanceMeters)} en auto; el viaje demora aproximadamente ${formatMapsDuration(route.durationSeconds)} según Google Maps.${trafficNote}`;
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? { ...message, content: reply }
              : message,
          ),
        );
      })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          requestVersion !== mapDestinationRequestVersionRef.current
        )
          return;
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content:
                    error instanceof Error
                      ? error.message
                      : "Google Maps no pudo medir la ruta. Probá de nuevo.",
                }
              : message,
          ),
        );
      })
      .finally(() => {
        if (mapSearchRequestRef.current?.controller === controller)
          mapSearchRequestRef.current = null;
      });
  };

  const handleWeatherQuery = (destination?: Destination) => {
    const weatherDestination =
      destination ??
      activeDestination ??
      (deviceLocation
        ? {
            id: "current-device-location",
            name: "tu ubicación actual",
            area: "Ubicación del dispositivo",
            searchTerms: [],
            latitude: deviceLocation.latitude,
            longitude: deviceLocation.longitude,
          }
        : ROSARIO_WEATHER_DESTINATION);
    if (destination) {
      setActiveDestination(destination);
      setActiveResults(
        searchParking(destination.name, destinations, availableOptions),
      );
    }
    const placeholderId = `weather-${Date.now()}`;
    setMessages((current) => [
      ...current,
      {
        id: placeholderId,
        role: "assistant",
        content: `Consultando el pronóstico para ${weatherDestination.name}…`,
        createdAt: new Date().toISOString(),
      },
    ]);
    void loadDestinationWeather(weatherDestination)
      .then((weather) => {
        const rainNotice =
          weather.rainChance === null
            ? "No hay probabilidad de lluvia disponible para este período."
            : `La probabilidad máxima de lluvia en las próximas horas es ${weather.rainChance}%.`;
        const hailNotice = weather.hailForecast
          ? "Open-Meteo incluye una hora con granizo explícito en el pronóstico. Esto no es una alerta oficial."
          : "El pronóstico consultado no muestra un código explícito de granizo en estas horas; eso no descarta riesgos ni reemplaza una alerta oficial.";
        const reply = `En ${weatherDestination.name}: ${weather.temperature} °C y ${weather.condition}. ${rainNotice} ${hailNotice} Fuente: Open-Meteo.`;
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? { ...message, content: reply, officialAlertLink: true }
              : message,
          ),
        );
      })
      .catch(() => {
        setMessages((current) =>
          current.map((message) =>
            message.id === placeholderId
              ? {
                  ...message,
                  content: `No pude consultar el pronóstico para ${weatherDestination.name}. No voy a inferir que el clima esté despejado ni que no haya riesgo.`,
                  officialAlertLink: true,
                }
              : message,
          ),
        );
      });
  };

  const handleUserMessage = (rawMessage: string, fromVoice = false) => {
    if (isListening && !fromVoice) {
      setNotice("Esperá a que termine la escucha antes de enviar el mensaje.");
      return;
    }
    const content = rawMessage.trim();
    if (!content || saving) return;
    mapDestinationRequestVersionRef.current += 1;
    if (mapSearchRequestRef.current) {
      const previousRequest = mapSearchRequestRef.current;
      previousRequest.controller.abort();
      setMessages((current) =>
        current.map((message) =>
          message.id === previousRequest.messageId
            ? {
                ...message,
                content:
                  "Esta búsqueda fue reemplazada por la consulta más reciente.",
              }
            : message,
        ),
      );
      mapSearchRequestRef.current = null;
    }
    const userMessage: Message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, userMessage]);
    setMessageText("");
    setNotice("");

    const normalized = normalizeDestinationQuery(content);
    const destination = resolveDestination(content);
    if (/^(?:hola )?co ?pilot(?:o)?$/.test(normalized)) {
      appendAssistant(
        hostMode
          ? "Acá estoy. Preguntame por el estado de tus garages, observaciones o próximos pasos."
          : "Acá estoy. Decime a dónde vas o preguntame qué opciones hay cerca.",
      );
      return;
    }
    const asksFrequentDestination =
      (normalized.includes("donde") ||
        normalized.includes("destino") ||
        normalized.includes("lugar")) &&
      (normalized.includes("mas seguido") ||
        normalized.includes("mas frecuente") ||
        normalized.includes("habitual") ||
        normalized.includes("suelo ir"));
    if (asksFrequentDestination) {
      const mostFrequent = frequentDestinations[0];
      if (!mostFrequent) {
        appendAssistant(
          "Todavía no tengo suficientes movimientos guardados para detectar un destino habitual. Cuando haya chats, estadías o lugares guardados en Movimientos, puedo sugerirte el que más se repita.",
        );
      } else if (mostFrequent.activityCount > 1) {
        appendAssistant(
          `Según tus movimientos de este mes, ${mostFrequent.destination.name} es el destino que más se repite (${mostFrequent.activityCount} actividades). Esto no confirma disponibilidad; si querés, vuelvo a buscar estacionamiento cerca.`,
        );
      } else {
        appendAssistant(
          `Todavía no hay suficientes movimientos para detectar un destino habitual. El más reciente es ${mostFrequent.destination.name}; puedo volver a buscar opciones cerca si querés.`,
        );
      }
      return;
    }
    const asksWeather =
      normalized.includes("clima") ||
      normalized.includes("lluvia") ||
      normalized.includes("llover") ||
      normalized.includes("granizo") ||
      normalized.includes("tiempo hace");
    const asksParkingProbability =
      (normalized.includes("probabilidad") ||
        normalized.includes("porcentaje") ||
        normalized.includes("chance")) &&
      (normalized.includes("estacionamiento") ||
        normalized.includes("estacionar") ||
        normalized.includes("cochera") ||
        normalized.includes("parking") ||
        normalized.includes("lugar"));
    if (asksParkingProbability) {
      appendAssistant(
        "No puedo calcular un porcentaje: Google Maps no informa ocupación ni cupos en tiempo real. Voy a buscar estacionamientos cercanos y mostrarte distancias medidas cuando estén disponibles; eso no confirma que haya lugar.",
      );
      const query =
        extractProbabilitySearchQuery(content) ??
        destination?.name ??
        activeDestination?.name;
      if (query && query.length >= 2) {
        searchGoogleDestination(query, content);
      } else {
        appendAssistant("Decime el destino y busco las opciones cercanas.");
      }
      return;
    }
    if (asksWeather) {
      if (destination || !hasNamedPlaceQuery(content)) {
        handleWeatherQuery(destination);
      } else {
        askGemini(content);
      }
      return;
    }
    const asksDistanceFromCurrentLocation =
      (normalized.includes("distancia") &&
        (normalized.includes("estoy") ||
          normalized.includes("hasta") ||
          normalized.includes("queda") ||
          normalized.includes("hay"))) ||
      normalized.includes("cuanto estoy") ||
      normalized.includes("que tan lejos");
    if (asksDistanceFromCurrentLocation) {
      const distanceTarget = destination ?? activeDestination;
      if (
        !distanceTarget ||
        distanceTarget.id === CURRENT_LOCATION_NEARBY_SEARCH_ID
      ) {
        appendAssistant(
          "Decime qué lugar o dirección querés medir. Primero lo ubico en Google Maps y después calculo la distancia desde tu ubicación.",
        );
      } else {
        answerDistanceToDestination(distanceTarget);
      }
      return;
    }
    const asksNearest =
      normalized.includes("mas cerca") ||
      normalized.includes("mas cercano") ||
      normalized.includes("mas cercana") ||
      normalized.includes("mas proximo") ||
      normalized.includes("mas proxima");
    const refersToCurrentLocation =
      normalized.includes("de mi ubicacion") ||
      normalized.includes("cerca de mi") ||
      normalized.includes("donde estoy") ||
      normalized.includes("desde mi ubicacion");
    if (
      asksNearest &&
      (refersToCurrentLocation || !hasNamedPlaceQuery(content))
    ) {
      searchNearestParkingFromCurrentLocation();
      return;
    }
    const asksAboutOwnGarage =
      normalized.includes("garage") ||
      normalized.includes("garages") ||
      normalized.includes("publicacion") ||
      normalized.includes("mi cochera") ||
      normalized.includes("mis cocheras") ||
      normalized.includes("anfitrion");
    if (hostMode || (hostAccountActive && asksAboutOwnGarage)) {
      const reviewOnly =
        normalized.includes("aprobar") ||
        normalized.includes("aprobacion") ||
        normalized.includes("publicar ya") ||
        normalized.includes("activar mi garage");
      const asksPayouts =
        normalized.includes("cobro") ||
        normalized.includes("retiro") ||
        normalized.includes("saldo") ||
        normalized.includes("ingreso");
      const asksSetup =
        normalized.includes("crear") ||
        normalized.includes("editar") ||
        normalized.includes("modificar") ||
        normalized.includes("completar") ||
        normalized.includes("datos") ||
        normalized.includes("foto");
      const asksReview =
        normalized.includes("revision") ||
        normalized.includes("observ") ||
        normalized.includes("rechaz") ||
        normalized.includes("pendiente") ||
        normalized.includes("estado") ||
        normalized.includes("que hago") ||
        normalized.includes("mis garage") ||
        normalized.includes("mis publicacion") ||
        normalized.includes("publicaciones") ||
        normalized.includes("garages");

      if (reviewOnly) {
        appendAssistant(
          "La aprobación de publicaciones la hace una persona del equipo después de revisar la información. Copilot puede mostrarte el estado y ayudarte a corregir observaciones, pero no puede aprobar, publicar ni cambiar el estado del garage.",
          undefined,
          false,
          undefined,
          undefined,
          { label: "Ver mis publicaciones", route: "HostHome" },
        );
        return;
      }
      if (asksPayouts) {
        if (normalized.includes("saldo") && session?.user.id) {
          const placeholderId = `host-balance-${Date.now()}`;
          setMessages((current) => [
            ...current,
            {
              id: placeholderId,
              role: "assistant",
              content: "Consultando tu saldo de anfitrión de demostración…",
              createdAt: new Date().toISOString(),
            },
          ]);
          void loadDemoHostFinance(session.user.id)
            .then((finance) => {
              const amount = new Intl.NumberFormat("es-AR", {
                style: "currency",
                currency: "ARS",
                maximumFractionDigits: 0,
              }).format(getAvailableHostBalance(finance));
              setMessages((current) =>
                current.map((message) =>
                  message.id === placeholderId
                    ? {
                        ...message,
                        content: `Tu saldo disponible para retirar es ${amount}. Es un saldo simulado; no representa dinero real ni una transferencia bancaria.`,
                        hostTask: {
                          label: "Ver cobros y retiros",
                          route: "HostPayouts",
                        },
                      }
                    : message,
                ),
              );
            })
            .catch(() =>
              setMessages((current) =>
                current.map((message) =>
                  message.id === placeholderId
                    ? {
                        ...message,
                        content:
                          "No pude leer el saldo de demostración guardado. Revisalo en Cobros y retiros.",
                        hostTask: {
                          label: "Ver cobros y retiros",
                          route: "HostPayouts",
                        },
                      }
                    : message,
                ),
              ),
            );
          return;
        }
        appendAssistant(
          "Los cobros y retiros de anfitrión siguen siendo una experiencia de demostración. Puedo llevarte a esa sección para ver lo disponible, pero no se inicia ningún pago ni retiro desde Copilot.",
          undefined,
          false,
          undefined,
          undefined,
          { label: "Ver cobros y retiros", route: "HostPayouts" },
        );
        return;
      }
      if (
        normalized.includes("que podes hacer") ||
        normalized.includes("ayuda")
      ) {
        appendAssistant(
          "Puedo consultar el estado y las observaciones de tus publicaciones, explicarte cómo completar una ficha y mostrarte el saldo de demostración para retirar. La aprobación de garages siempre la hace una persona; Copilot no modifica ni publica datos.",
        );
        return;
      }
      if (!asksReview && !asksSetup) {
        askGemini(content);
        return;
      }
      if (hostSpotsLoading) {
        appendAssistant(
          "Estoy consultando tus publicaciones de anfitrión. Probá de nuevo en un momento.",
        );
        return;
      }
      if (!hostSpots.length) {
        appendAssistant(
          "Todavía no encuentro garages enviados desde esta cuenta. Podés empezar una publicación; te voy guiando con los datos y requisitos. Cuando la envíes, una persona revisará la publicación manualmente.",
          undefined,
          false,
          undefined,
          undefined,
          { label: "Crear publicación", route: "HostSetup" },
        );
        return;
      }

      if (asksSetup) {
        appendAssistant(
          "La ficha se completa en Publicaciones. Ahí podés crear o editar los datos del garage. Si modificás una ficha observada o ya enviada, vuelve a revisión manual; yo no puedo guardarla ni cambiar su estado por vos.",
          undefined,
          false,
          undefined,
          undefined,
          { label: "Abrir mis publicaciones", route: "HostSetup" },
        );
        return;
      }

      const matchingSpot = hostSpots.find((spot) => {
        const garageName = normalizeDestinationQuery(spot.garageName);
        return garageName.length >= 4 && normalized.includes(garageName);
      });
      const relevantSpots = matchingSpot ? [matchingSpot] : hostSpots;
      const pending = relevantSpots.filter((spot) =>
        ["draft", "in_review", "changes_requested"].includes(spot.status),
      );
      const summaries = relevantSpots.map((spot) => {
        const statusLabel = {
          draft: "borrador",
          in_review: "en revisión manual",
          changes_requested: "con observaciones",
          approved: "aprobado",
          paused: "pausado",
          archived: "archivado",
        }[spot.status];
        if (spot.status === "changes_requested" && spot.reviewNote?.trim()) {
          return `${spot.garageName}: ${statusLabel} — ${spot.reviewNote.trim().slice(0, 240)}. Corregí la ficha desde Publicaciones; después vuelve a revisión humana.`;
        }
        if (spot.status === "in_review") {
          return `${spot.garageName}: ${statusLabel}. No hace falta volver a enviarlo; esperá la evaluación manual.`;
        }
        if (spot.status === "draft") {
          return `${spot.garageName}: borrador. Completá y enviá la ficha desde Publicaciones para que la revise una persona.`;
        }
        if (spot.status === "paused") {
          return `${spot.garageName}: pausado. Si querés volver a ofrecerlo, abrí la ficha desde Publicaciones; al reactivarlo se envía a revisión manual.`;
        }
        return `${spot.garageName}: ${statusLabel}`;
      });
      const response = `${matchingSpot ? "Estado de la publicación" : asksReview ? "Estado actual" : "Resumen de tus publicaciones"}: ${matchingSpot ? summaries[0] : `${hostSpots.length} ${hostSpots.length === 1 ? "publicación" : "publicaciones"}: ${summaries.join("; ")}`}. ${pending.length ? "La revisión la resuelve manualmente una persona; Copilot no puede aprobar ni cambiar estados." : "No veo publicaciones pendientes de acción en este momento."} La disponibilidad y las reservas se confirman por sus propios flujos.`;
      appendAssistant(
        response,
        undefined,
        false,
        undefined,
        undefined,
        asksSetup ||
          relevantSpots.some((spot) =>
            ["draft", "changes_requested", "paused"].includes(spot.status),
          )
          ? { label: "Revisar mis publicaciones", route: "HostSetup" }
          : { label: "Ver mis garages", route: "HostHome" },
      );
      return;
    }
    const asksSensitiveData =
      normalized.includes("mi dni") ||
      normalized.includes("numero de tarjeta") ||
      normalized.includes("datos de mi tarjeta") ||
      normalized.includes("mi cbu") ||
      normalized.includes("mi contrasena") ||
      normalized.includes("mi patente");
    if (asksSensitiveData) {
      appendAssistant(
        "No puedo consultar ni mostrar datos sensibles como DNI, datos completos de tarjetas, claves, CBU o patente. Esos datos quedan fuera de las consultas de Copilot.",
      );
      return;
    }

    if (
      normalized.includes("que podes hacer") ||
      normalized.includes("como funciona copilot") ||
      normalized.includes("ayuda")
    ) {
      appendAssistant(
        "Puedo ayudarte a buscar estacionamientos cerca de un destino, comparar distancia y tipo de ficha, consultar el clima, abrir ubicaciones verificables en mapas, revisar tu estadía y preparar una extensión, consultar tu saldo de demostración o recuperar dónde guardaste el auto. No confirmo disponibilidad, no invento precios y no reservo ni cobro sin pasar por el flujo normal y pedirte confirmación.",
      );
      return;
    }

    const asksWalletBalance =
      normalized.includes("saldo") ||
      normalized.includes("balance") ||
      normalized.includes("cuanto dinero tengo") ||
      normalized.includes("cuanta plata tengo") ||
      normalized.includes("dinero disponible");
    if (asksWalletBalance) {
      if (!session?.user.id) {
        appendAssistant(
          "Para consultar tu saldo necesito que inicies sesión. El saldo de esta versión es de demostración y no representa dinero real.",
        );
        return;
      }
      const placeholderId = `wallet-balance-${Date.now()}`;
      setMessages((current) => [
        ...current,
        {
          id: placeholderId,
          role: "assistant",
          content: "Consultando tu saldo de demostración…",
          createdAt: new Date().toISOString(),
        },
      ]);
      void loadDemoWallet(session.user.id)
        .then((wallet) => {
          const amount = new Intl.NumberFormat("es-AR", {
            style: "currency",
            currency: "ARS",
            maximumFractionDigits: 0,
          }).format(getDemoWalletBalance(wallet));
          setMessages((current) =>
            current.map((message) =>
              message.id === placeholderId
                ? {
                    ...message,
                    content: `Tu saldo disponible de demostración es ${amount}. Es un dato local de prueba; no representa fondos reales ni movimientos bancarios.`,
                  }
                : message,
            ),
          );
        })
        .catch(() => {
          setMessages((current) =>
            current.map((message) =>
              message.id === placeholderId
                ? {
                    ...message,
                    content:
                      "No pude leer tu saldo guardado en este dispositivo. Abrí Mi cuenta → Saldo y movimientos para revisarlo.",
                  }
                : message,
            ),
          );
        });
      return;
    }

    const asksSavedCarLocation =
      normalized.includes("donde deje el auto") ||
      normalized.includes("donde estacione el auto") ||
      normalized.includes("donde esta mi auto") ||
      normalized.includes("donde lo deje estacionado") ||
      normalized.includes("ultima ubicacion del auto");
    if (asksSavedCarLocation) {
      if (!session || !apiUrl) {
        appendAssistant(
          "Para consultar dónde dejaste el auto necesito una sesión iniciada y conexión con la API.",
        );
        return;
      }
      const placeholderId = `parked-location-${Date.now()}`;
      setMessages((current) => [
        ...current,
        {
          id: placeholderId,
          role: "assistant",
          content: "Buscando la última ubicación que guardaste…",
          createdAt: new Date().toISOString(),
        },
      ]);
      void fetch(`${apiUrl}/v1/copilot/parked-location`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then(async (response) => {
          const body = (await response.json()) as
            SavedParkedLocationResponse | { error?: { message?: string } };
          if (!response.ok || !("location" in body)) {
            throw new Error(
              ("error" in body ? body.error?.message : undefined) ??
                "No pudimos consultar tu ubicación guardada.",
            );
          }
          const location = body.location;
          const destinationName = location
            ? destinations.find((item) => item.id === location.destinationId)
                ?.name
            : undefined;
          const reply = location
            ? `La última referencia que guardaste es ${location.title}, ${location.address}${destinationName ? `, cerca de ${destinationName}` : ""}. La guardaste el ${formatRosarioDateTime(location.savedAt)}. Es una ubicación informativa, no un estacionamiento reservado; no guardamos coordenadas exactas ni datos del vehículo.`
            : "Todavía no guardaste dónde quedó el auto. En una referencia informativa, tocá “Dejé el auto acá” y confirmá para guardarla en Movimientos durante un mes.";
          setMessages((current) =>
            current.map((message) =>
              message.id === placeholderId
                ? { ...message, content: reply }
                : message,
            ),
          );
        })
        .catch((caught) => {
          setMessages((current) =>
            current.map((message) =>
              message.id === placeholderId
                ? {
                    ...message,
                    content:
                      caught instanceof Error
                        ? caught.message
                        : "No pude consultar la ubicación guardada.",
                  }
                : message,
            ),
          );
        });
      return;
    }

    const asksNavigation =
      normalized.includes("como llego") ||
      normalized.includes("llevame") ||
      normalized.includes("navegar") ||
      normalized.includes("abrir mapa") ||
      normalized.includes("indicame el camino") ||
      normalized.includes("quiero ir a") ||
      normalized.includes("ruta") ||
      normalized.includes("cuanto tardo") ||
      normalized.includes("cuanto demora") ||
      normalized.includes("tiempo de viaje") ||
      normalized.includes("cuanto me toma");
    if (asksNavigation) {
      const destinationAlreadySearched = Boolean(
        destination &&
        activeDestination?.id === destination.id &&
        activeResults.some(
          (option) =>
            option.dataSource === "google_places" ||
            option.dataSource === "verified_catalog",
        ),
      );
      const namesCurrentDestination = Boolean(
        activeDestination &&
        normalizeDestinationQuery(content).includes(
          normalizeDestinationQuery(activeDestination.name),
        ),
      );
      if (
        (destination && !destinationAlreadySearched) ||
        (!destination &&
          hasNamedPlaceQuery(content) &&
          !namesCurrentDestination)
      ) {
        searchGoogleDestination(
          extractGoogleSearchQuery(content) || content,
          content,
        );
        return;
      }
      const routeDestination = destination ?? activeDestination;
      const routeOptions = destination
        ? searchParking(destination.name, destinations, availableOptions)
        : activeResults;
      if (!routeDestination || routeOptions.length === 0) {
        if (!destination && !activeDestination) {
          appendAssistant(
            "Decime el nombre o la dirección del lugar y busco estacionamientos cercanos.",
          );
          return;
        }
        appendAssistant(
          "No tengo opciones verificables para ese destino todavía. Decime el nombre o la dirección y lo busco en Google Maps.",
        );
        return;
      }
      if (destination) {
        setActiveDestination(destination);
        setActiveResults(routeOptions);
      }
      const namedOption =
        routeOptions.find((option) => {
          const name = normalizeDestinationQuery(option.title);
          return name.length >= 4 && normalized.includes(name);
        }) ??
        (normalized.includes("mas cerca") || normalized.includes("mas proximo")
          ? [...routeOptions].sort(
              (left, right) =>
                left.destinationDistanceMeters -
                right.destinationDistanceMeters,
            )[0]
          : undefined);
      if (!namedOption) {
        const bestGoogleOption = routeOptions.find(
          (option) =>
            option.dataSource === "google_places" ||
            option.dataSource === "verified_catalog",
        );
        if (
          bestGoogleOption &&
          /\b(mejor|conviene|llevame|vamos con esa|mas cerca|mas proximo)\b/.test(
            normalized,
          )
        ) {
          setFocusedOptionId(bestGoogleOption.id);
          appendAssistant(
            `Marqué ${bestGoogleOption.title} en el mapa. Es la opción con el recorrido a pie más corto entre las que encontré; Google no informa ocupación ni precio, así que no puedo confirmar que esté libre o que sea la más económica. La ruta en auto y el tramo a pie se calculan en el mapa.`,
            [bestGoogleOption.id],
          );
          return;
        }
        appendAssistant(
          "¿A cuál opción querés ir? Tocá «Ver ruta en el mapa» en una ficha para calcular el recorrido en auto y el tramo a pie.",
          routeOptions.map((option) => option.id),
        );
        return;
      }

      if (
        namedOption.dataSource === "google_places" ||
        namedOption.dataSource === "verified_catalog"
      ) {
        setFocusedOptionId(namedOption.id);
        appendAssistant(
          `Marqué ${namedOption.title} en el mapa. Google Maps calcula la ruta en auto desde tu ubicación y el tramo a pie hasta ${routeDestination.name}. Su disponibilidad y precio no están verificados.`,
          [namedOption.id],
        );
        return;
      }

      const mapUrl = getParkingMapUrl(namedOption);
      if (!mapUrl) {
        appendAssistant(
          `${namedOption.title} no tiene una ubicación exacta con fuente apta para navegación. Te muestro su ficha para que revises si es una referencia informativa, una publicación de anfitrión aproximada o un dato de demostración.`,
          [namedOption.id],
        );
        return;
      }

      appendAssistant(
        `Puedo abrir la ubicación registrada de ${namedOption.title} en una app de mapas. Es una referencia comunitaria que puede estar desactualizada y no confirma que el estacionamiento opere o tenga lugar. La app externa calcula la ruta y el tiempo; Izipark no muestra ETA.`,
        [namedOption.id],
        false,
        namedOption.id,
      );
      return;
    }

    const asksOptionType =
      normalized.includes("diferencia") ||
      normalized.includes("informativo") ||
      normalized.includes("se puede reservar") ||
      normalized.includes("reservable") ||
      normalized.includes("integrado");
    if (asksOptionType) {
      const typeResults = destination
        ? searchParking(destination.name, destinations, availableOptions)
        : activeResults;
      if (destination) {
        setActiveDestination(destination);
        setActiveResults(typeResults);
      }
      if (!typeResults.length) {
        appendAssistant(
          "Decime primero tu destino y busco opciones. Después te explico cuáles son referencias informativas y cuáles aparecen como publicaciones reservables; no voy a presentar una reserva como confirmada si el flujo no la valida.",
        );
        return;
      }
      const explanations = typeResults.map((option) => {
        const isDemoHostReservable =
          option.dataSource === "host" && option.listingMode === "reservable";
        return isDemoHostReservable
          ? `• ${option.title}: publicación de anfitrión marcada como reservable en la demo. No confirma disponibilidad ni ubicación exacta y no equivale a una reserva confirmada.`
          : `• ${option.title}: referencia informativa; no se reserva desde esta ficha.`;
      });
      appendAssistant(
        `En estos resultados, “reservable” describe una publicación que puede entrar al flujo de reserva de Izipark; “informativa” solo orienta y no permite reservar. En esta demo, ninguna etiqueta por sí sola confirma que haya lugar.\n\n${explanations.join("\n")}`,
        typeResults.map((option) => option.id),
      );
      return;
    }

    const asksExtension =
      normalized.includes("extender") ||
      normalized.includes("extension") ||
      normalized.includes("prorrogar") ||
      normalized.includes("ampliar mi estadia") ||
      normalized.includes("mas tiempo en la cochera");
    const asksCurrentStay =
      normalized.includes("mi estadia") ||
      normalized.includes("mi estancia") ||
      normalized.includes("mi sesion") ||
      normalized.includes("sesion activa") ||
      normalized.includes("estado de mi reserva") ||
      normalized.includes("reserva activa") ||
      normalized.includes("donde estoy actualmente") ||
      normalized.includes("en que cochera estoy") ||
      normalized.includes("cuanto tiempo me queda") ||
      normalized.includes("donde estoy estacionado") ||
      normalized.includes("donde deje el auto") ||
      normalized.includes("cuando termina mi estadia") ||
      normalized.includes("a que hora salgo") ||
      normalized.includes("mi salida actual");
    if (asksCurrentStay && !asksExtension) {
      if (!activeStay) {
        appendAssistant(
          "No encuentro una estadía de prueba activa asociada a tu cuenta. No se cambió ningún horario ni disponibilidad.",
        );
        return;
      }
      appendAssistant(
        `Tu estadía activa es en ${activeStay.title}, ${activeStay.address}. Entrada: ${formatRosarioDateTime(activeStay.startsAt)}; salida registrada: ${formatRosarioDateTime(activeStay.endsAt)}. Es una estadía simulada; la disponibilidad no está verificada. No consulto ni comparto datos de patente o pago.`,
      );
      return;
    }
    if (asksExtension) {
      if (!activeStay) {
        appendAssistant(
          "No encuentro una estadía activa asociada a tu cuenta. No se cambió ningún horario ni disponibilidad. Cuando tengas una estadía de prueba activa, puedo consultar una extensión y mostrarte su resumen antes de pedir confirmación.",
        );
        return;
      }
      appendAssistant(
        `Veo tu estadía de prueba en ${activeStay.title}, con salida actual ${formatRosarioTime(activeStay.endsAt)}. Puedo cotizar una nueva salida. No voy a cambiarla hasta que revises el importe y confirmes la extensión.`,
      );
      beginExtension();
      return;
    }

    const asksBooking =
      normalized.includes("reservar") ||
      normalized.includes("hacer una reserva") ||
      normalized.includes("iniciar una estadia") ||
      normalized.includes("preparar una estadia") ||
      normalized.includes("cotizar") ||
      normalized.includes("cotizacion") ||
      normalized.includes("cuanto cuesta") ||
      normalized.includes("cuanto sale") ||
      normalized.includes("precio de la estadia");
    if (asksBooking) {
      const bookingDestination = destination ?? activeDestination;
      const bookingResults = destination
        ? searchParking(destination.name, destinations, availableOptions)
        : activeResults;
      if (destination) {
        setActiveDestination(destination);
        setActiveResults(bookingResults);
      }
      if (!bookingDestination || bookingResults.length === 0) {
        if (!bookingDestination && hasNamedPlaceQuery(content)) {
          searchGoogleDestination(
            extractGoogleSearchQuery(content) || content,
            content,
          );
          return;
        }
        appendAssistant(
          "Decime primero a dónde vas y busco opciones. Después puedo ayudarte a consultar una cotización o preparar el paso hacia una estadía, pero no voy a reservar ni cobrar sin que revises el resumen y confirmes.",
        );
        return;
      }

      const namedBookingOption = bookingResults.find((option) => {
        const name = normalizeDestinationQuery(option.title);
        return name.length >= 4 && normalized.includes(name);
      });
      if (namedBookingOption && namedBookingOption.id !== "demo-riomio-01") {
        appendAssistant(
          `${namedBookingOption.title} es una referencia informativa o no tiene un flujo de reserva conectado. No puedo iniciar una estadía para esa opción. Puedo mostrarte el detalle para revisar su fuente y condiciones.`,
          [namedBookingOption.id],
        );
        return;
      }

      // The demo API currently accepts only this single simulated private spot.
      // Keep the handoff allowlisted so other host listings aren't implied bookable.
      const eligibleOptions = bookingResults.filter(
        (option) => option.id === "demo-riomio-01",
      );
      const selectedBookingOption =
        namedBookingOption ??
        (eligibleOptions.length === 1 ? eligibleOptions[0] : undefined);
      if (!selectedBookingOption) {
        appendAssistant(
          eligibleOptions.length
            ? "Encontré más de una opción con flujo de reserva de prueba. Elegí cuál querés revisar; no se iniciará ningún bloqueo ni pago desde este mensaje."
            : `No hay una opción con reserva conectada para ${bookingDestination.name}. Las fichas disponibles son informativas o de demostración y no puedo convertirlas en reservas.`,
          bookingResults.map((option) => option.id),
        );
        return;
      }

      appendAssistant(
        `Antes de continuar, revisá este resumen: opción ${selectedBookingOption.title}; destino ${bookingDestination.name}; cochera de demostración; disponibilidad sin verificar. Todavía no calculé una cotización, no se creó un bloqueo y no se reservó ni cobró nada. Si confirmás, abriré el flujo normal para que completes horario y vehículo, consultes la cotización y decidas allí si continuar.`,
        [selectedBookingOption.id],
        false,
        undefined,
        selectedBookingOption.id,
      );
      return;
    }

    if (destination) {
      searchGoogleDestination(destination, content);
      return;
    }

    const requestsNearbyParking =
      normalized.includes("estacion") ||
      normalized.includes("cochera") ||
      normalized.includes("garage") ||
      normalized.includes("parking") ||
      normalized.includes("quiero ir") ||
      normalized.includes("llevame") ||
      normalized.includes("buscame") ||
      normalized.includes("buscar");
    if (requestsNearbyParking && hasNamedPlaceQuery(content)) {
      searchGoogleDestination(
        extractGoogleSearchQuery(content) || content,
        content,
      );
      return;
    }

    if (asksNearest) {
      const nearest = [...activeResults].sort(
        (left, right) =>
          left.destinationDistanceMeters - right.destinationDistanceMeters,
      )[0];
      if (!nearest || !activeDestination) {
        appendAssistant(
          "Primero decime a qué lugar vas y busco opciones para poder compararlas.",
        );
      } else {
        appendAssistant(
          `${nearest.title} figura como la opción con menor distancia aproximada al destino en estos resultados. Es una referencia en línea recta, no un tiempo ni una ruta de manejo.`,
          [nearest.id],
        );
      }
      return;
    }

    if (normalized.includes("barat") || normalized.includes("precio")) {
      appendAssistant(
        "No puedo identificar la opción más barata con confianza: esta búsqueda no tiene precios vigentes y comparables para tu estadía. Las tarifas de demostración o informadas por anfitriones no son una cotización confirmada.",
        activeResults.map((option) => option.id),
      );
      return;
    }

    if (
      normalized.includes("disponible") ||
      normalized.includes("libre") ||
      normalized.includes("lugar hay")
    ) {
      appendAssistant(
        "No puedo confirmar si hay lugar. La disponibilidad de estas opciones no está verificada en tiempo real.",
        activeResults.map((option) => option.id),
      );
      return;
    }

    if (
      normalized.includes("ruta") ||
      normalized.includes("cuanto tardo") ||
      normalized.includes("minutos") ||
      normalized.includes("como llego")
    ) {
      appendAssistant(
        "Todavía no tenemos una fuente de rutas, tráfico o ETA conectada. Puedo mostrarte las opciones registradas cerca del destino, pero no estimar cuánto vas a tardar.",
        activeResults.map((option) => option.id),
      );
      return;
    }

    if (activeResults.length > 0 && activeDestination) {
      askGemini(content);
      return;
    }

    askGemini(content);
  };

  handleVoiceTranscriptRef.current = (text) => handleUserMessage(text, true);

  useEffect(() => {
    const initialDestination = route.params?.destination?.trim();
    if (!initialDestination || initialDestinationHandledRef.current) return;
    initialDestinationHandledRef.current = true;
    handleUserMessage(initialDestination);
  }, [route.params?.destination]);

  useEffect(() => {
    const prompt = route.params?.initialPrompt?.trim();
    if (!prompt) {
      initialPromptHandledRef.current = "";
      return;
    }
    if (initialPromptHandledRef.current === prompt) return;
    if (hostMode && hostSpotsLoading) return;
    initialPromptHandledRef.current = prompt;
    handleUserMessage(prompt);
    navigation.setParams({ initialPrompt: undefined });
  }, [hostMode, hostSpotsLoading, navigation, route.params?.initialPrompt]);

  useEffect(() => {
    if (
      !route.params?.startExtension ||
      !route.params.stayId ||
      !activeStay ||
      activeStay.bookingId !== route.params.stayId ||
      autoStartExtensionHandledRef.current
    )
      return;
    autoStartExtensionHandledRef.current = true;
    handleUserMessage("Quiero extender mi estadía");
  }, [activeStay, route.params?.startExtension, route.params?.stayId]);

  useEffect(() => {
    if (!route.params?.startVoice || autoStartVoiceHandledRef.current) return;
    if (
      route.params.destination?.trim() &&
      !initialDestinationHandledRef.current
    )
      return;
    autoStartVoiceHandledRef.current = true;
    void startVoiceMode();
  }, [route.params?.startVoice, route.params?.destination]);

  const finishConversation = () => {
    stopVoiceMode();
    const hasUserMessages = messages.some((message) => message.role === "user");
    if (!hasUserMessages) {
      navigation.goBack();
      return;
    }
    if (!session) {
      Alert.alert(
        "Conversación sin guardar",
        "Para conservarla en Movimientos necesitás iniciar sesión. Podés seguir conversando o cerrar ahora.",
        [
          { text: "Seguir conversando", style: "cancel" },
          { text: "Cerrar sin guardar", onPress: () => navigation.goBack() },
        ],
      );
      return;
    }
    if (!apiUrl) {
      setNotice(
        "No se pudo guardar: la API no está configurada. El hilo sigue abierto.",
      );
      return;
    }

    setSaving(true);
    setNotice("");
    const firstUserMessage = messages.find(
      (message) => message.role === "user",
    );
    void fetch(`${apiUrl}/v1/copilot/conversations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        conversationId: conversationId.current,
        title: (firstUserMessage?.content ?? "Conversación con Copilot").slice(
          0,
          120,
        ),
        messages: messages.map(
          ({ role, content, createdAt, optionIds, hostTask }) => ({
            role,
            content,
            createdAt,
            ...(optionIds?.length ? { optionIds } : {}),
            ...(hostTask ? { hostTask } : {}),
          }),
        ),
        context: {
          ...(hostMode ? { hostMode: true } : {}),
          ...(activeDestination ? { destinationId: activeDestination.id } : {}),
          ...(activeResults.length
            ? { optionIds: activeResults.map((option) => option.id) }
            : {}),
        },
      }),
    })
      .then((response) => {
        if (!response.ok)
          throw new Error("No se pudo guardar la conversación.");
        navigation.goBack();
      })
      .catch(() => {
        setNotice(
          "No se pudo guardar la conversación. Sigue abierta; podés volver a intentarlo.",
        );
      })
      .finally(() => setSaving(false));
  };

  const mapSection = activeDestination ? (
    <View
      style={styles.mapSection}
      onLayout={(event) => {
        mapSectionOffsetRef.current = event.nativeEvent.layout.y;
      }}
    >
      <View style={styles.mapHeading}>
        <AppText variant="title">Mapa y opciones</AppText>
        <AppText color="muted" variant="caption">
          {activeResults.length
            ? activeDestination.id === CURRENT_LOCATION_NEARBY_SEARCH_ID
              ? "Opciones ordenadas desde tu ubicación. Tocá un marcador para ver su ficha y ruta."
              : "La tarjeta muestra una recomendación; tocá cualquier marcador para ver las demás opciones."
            : activeDestination.id === CURRENT_LOCATION_NEARBY_SEARCH_ID
              ? "No encontramos estacionamientos cerca de tu ubicación."
              : "El destino está marcado. No encontramos estacionamientos en el radio de búsqueda."}
        </AppText>
        {mapRouteInfo ? (
          <View
            style={[
              styles.mapRouteStatus,
              darkMode && styles.mapRouteStatusDark,
            ]}
          >
            <AppText color="muted" variant="caption">
              {mapRouteInfo.status === "ready"
                ? (mapRouteInfo.summary ??
                  "Recorrido calculado por Google Maps.")
                : mapRouteInfo.status === "loading"
                  ? "Calculando el recorrido desde tu ubicación…"
                  : mapRouteInfo.status === "unavailable"
                    ? (mapRouteInfo.error ??
                      "No se pudo calcular el recorrido.")
                    : deviceLocation
                      ? "El recorrido aparece al elegir una cochera."
                      : "Activá tu ubicación para calcular el recorrido."}
            </AppText>
            {hasElevatedRouteTraffic(mapRouteInfo) ? (
              <AppText
                style={[
                  styles.mapTrafficNotice,
                  darkMode && styles.mapTrafficNoticeDark,
                ]}
              >
                Tránsito más lento de lo habitual en el recorrido. Podría haber
                más demanda al llegar; los cupos no están confirmados.
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>
      {activeResults[0] ? (
        <CopilotRecommendationCard
          option={activeResults[0]}
          rank={1}
          routeSelected={focusedOptionId === activeResults[0].id}
          savingLocation={savingParkedLocationId === activeResults[0].id}
          canSaveLocation={isInformationalPlace(activeResults[0])}
          onOpenDetail={() =>
            navigation.navigate("ParkingOptionDetail", {
              optionId: activeResults[0]!.id,
            })
          }
          onShowRoute={() => focusRecommendationOnMap(activeResults[0]!.id)}
          onSaveLocation={() => requestParkedLocationSave(activeResults[0]!)}
        />
      ) : null}
      <ParkingResultsMap
        destination={activeDestination}
        destinationIsCurrentLocation={
          activeDestination.id === CURRENT_LOCATION_NEARBY_SEARCH_ID
        }
        options={activeResults}
        userLocation={deviceLocation}
        focusOptionId={focusedOptionId}
        onRouteInfoChange={setMapRouteInfo}
        onOpenOption={(optionId) =>
          navigation.navigate("ParkingOptionDetail", { optionId })
        }
      />
    </View>
  ) : null;

  useEffect(() => {
    if (!activeDestination) return;
    const frame = requestAnimationFrame(() => {
      conversationScrollRef.current?.scrollTo({
        y: Math.max(0, mapSectionOffsetRef.current - 12),
        animated: true,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeDestination?.id]);

  const copilotComposer = (
    <View style={[styles.composerDock, darkMode && styles.composerDockDark]}>
      {notice ? (
        <AppText color="accent" variant="caption" accessibilityRole="alert">
          {notice}
        </AppText>
      ) : null}
      {notice && /micrófono|oírte|escucha|servicio de voz/i.test(notice) ? (
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel="Ver cómo configurar el micrófono"
          onPress={() =>
            Alert.alert(
              "Configurar micrófono",
              "En el emulador: abrí los tres puntos (⋮) de la barra lateral, entrá en Microphone y activá “Enable Host Microphone Access” o “Virtual microphone uses host audio input”. Permití el acceso si Windows lo solicita. Después, en Android, revisá Ajustes > Apps > Izipark > Permisos > Micrófono. En un teléfono, comprobá también que el sistema tenga un servicio de reconocimiento de voz instalado.",
              [
                { text: "Ahora no", style: "cancel" },
                {
                  text: "Permisos de Izipark",
                  onPress: () => {
                    void Linking.openSettings().catch(() =>
                      setNotice(
                        "Abrí Ajustes de Android > Apps > Izipark > Permisos > Micrófono.",
                      ),
                    );
                  },
                },
              ],
            )
          }
          style={({ pressed }) => [
            styles.micHelpButton,
            pressed && styles.pressed,
          ]}
        >
          <AppIcon name="info" size={14} color={colors.primary} />
          <AppText color="primary" variant="caption">
            Cómo configurar el micrófono
          </AppText>
        </AnimatedPressable>
      ) : null}
      {voiceMode || isStarting || speakingMessageId ? (
        <View
          style={styles.composerVoiceStatus}
          accessibilityLiveRegion="polite"
        >
          <VoiceWaveform activity={voiceActivity} />
          <AppText
            color="primary"
            variant="caption"
            style={styles.composerVoiceLabel}
          >
            {isListening
              ? "Te escucho. Hablá ahora."
              : speakingMessageId
                ? "Copilot está respondiendo en voz alta."
                : isStarting
                  ? "Activando el micrófono…"
                  : "Procesando tu consulta…"}
          </AppText>
        </View>
      ) : null}
      <View style={[styles.composer, darkMode && styles.composerDark]}>
        <TextInput
          accessibilityLabel="Mensaje para Copilot Izipark"
          accessibilityHint={
            hostMode
              ? "Escribí una consulta sobre tu experiencia como anfitrión"
              : "Escribí una pregunta, destino o consulta sobre tu cuenta"
          }
          autoCapitalize="sentences"
          autoCorrect
          blurOnSubmit
          editable={!voiceMode && !isStarting}
          maxLength={2_000}
          multiline
          onChangeText={setMessageText}
          onSubmitEditing={() => handleUserMessage(messageText)}
          placeholder="Preguntale algo a Copilot…"
          placeholderTextColor={
            darkMode ? darkColors.textMuted : colors.textMuted
          }
          returnKeyType="send"
          selectionColor={darkMode ? darkColors.primary : colors.primary}
          style={[styles.composerInput, darkMode && styles.composerInputDark]}
          value={messageText}
        />
        <View style={styles.composerBottomRow}>
          <AppText
            color="muted"
            variant="caption"
            style={styles.composerPrivacy}
            numberOfLines={2}
          >
            No compartas datos sensibles.
          </AppText>
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel={
              voiceMode ? "Detener escucha" : "Hablar con Copilot"
            }
            accessibilityState={{ selected: voiceMode, disabled: isStarting }}
            disabled={isStarting}
            onPress={() => void startVoiceMode()}
            style={({ pressed }) => [
              styles.composerIconButton,
              darkMode && styles.composerIconButtonDark,
              voiceMode && styles.composerSendButton,
              darkMode && voiceMode && styles.composerSendButtonDark,
              pressed && styles.pressed,
            ]}
          >
            <AppIcon
              name="microphone"
              size={18}
              color={voiceMode ? colors.onPrimary : colors.primary}
            />
          </AnimatedPressable>
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel="Enviar mensaje a Copilot"
            disabled={!messageText.trim() || saving || isListening || voiceMode}
            onPress={() => handleUserMessage(messageText)}
            style={({ pressed }) => [
              styles.composerIconButton,
              styles.composerSendButton,
              darkMode && styles.composerSendButtonDark,
              (!messageText.trim() || saving || isListening || voiceMode) &&
                styles.composerSendDisabled,
              darkMode &&
                (!messageText.trim() || saving || isListening || voiceMode) &&
                styles.composerSendDisabledDark,
              pressed && styles.pressed,
            ]}
          >
            <AppIcon name="arrow-right" size={18} color={colors.onPrimary} />
          </AnimatedPressable>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.screenRoot}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoider}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Screen
          scrollable
          onScrollViewReady={(scrollView) => {
            conversationScrollRef.current = scrollView;
          }}
          scrollToEndKey={
            activeDestination
              ? undefined
              : isListening
                ? messageText
                : `${messages.length}:${messages[messages.length - 1]?.content ?? ""}`
          }
          contentStyle={styles.content}
          footer={copilotComposer}
        >
          <View style={styles.header}>
            <AnimatedPressable
              accessibilityLabel="Volver"
              accessibilityRole="button"
              onPress={() => navigation.goBack()}
              style={({ pressed }) => [
                styles.backButton,
                darkMode && styles.backButtonDark,
                pressed && styles.pressed,
              ]}
            >
              <AppIcon name="arrow-left" size={22} color={darkMode ? darkColors.accent : colors.primary} />
            </AnimatedPressable>
            <View style={styles.headerCopy}>
              <AppText variant="title">Copilot Izipark</AppText>
              <AppText color="muted" variant="caption">
                Asistente de Izipark · texto y voz
              </AppText>
            </View>
            <AnimatedPressable
              accessibilityLabel="Terminar conversación"
              accessibilityRole="button"
              disabled={saving}
              onPress={finishConversation}
              style={({ pressed }) => [
                styles.finishButton,
                darkMode && styles.finishButtonDark,
                pressed && styles.pressed,
              ]}
            >
              <AppText
                color="primary"
                variant="caption"
                style={styles.finishText}
              >
                {saving ? "Guardando…" : "Terminar"}
              </AppText>
            </AnimatedPressable>
          </View>

          {isListening || speakingMessageId || isStarting || voiceMode ? (
          <Surface elevated style={styles.statusCard}>
            <View style={styles.statusIcon}>
              <AppIcon
                name={
                  isListening
                    ? "microphone"
                    : speakingMessageId
                      ? "volume"
                      : "info"
                }
                size={19}
                color={colors.onPrimary}
              />
            </View>
            <View style={styles.statusCopy}>
              <AppText variant="label">
                {isListening
                  ? "Te estoy escuchando"
                  : speakingMessageId
                    ? "Copilot te está hablando"
                    : isStarting
                      ? "Activando el micrófono"
                      : voiceMode
                        ? "Estoy preparando la respuesta"
                        : "Preparando Copilot"}
              </AppText>
              <AppText color="muted" variant="caption">
                {isListening
                  ? "Decime el destino o qué necesitás; voy a mostrar lo que entendí y responderte."
                  : speakingMessageId
                    ? "Uso la mejor voz en español disponible y el volumen de voz al máximo."
                    : voiceMode
                      ? "Una consulta por vez. Tocá el micrófono cuando quieras volver a hablar."
                      : deviceLocation
                        ? "Ubicación activa: puedo ordenar estacionamientos por distancia y calcular rutas."
                        : "Ubicación pendiente: activala para que pueda calcular distancias desde donde estás."}
              </AppText>
            </View>
            {voiceMode || isStarting || speakingMessageId ? (
              <VoiceWaveform activity={voiceActivity} />
            ) : null}
          </Surface>
          ) : null}

          {!hostMode && activeStay ? (
            <Surface style={styles.activeStayContext}>
              <View style={styles.activeStayTitleRow}>
                <AppIcon name="garage" size={18} color={colors.primary} />
                <AppText
                  color="primary"
                  variant="caption"
                  style={styles.activeStayEyebrow}
                >
                  TU ESTADÍA ACTIVA · DEMO
                </AppText>
              </View>
              <AppText variant="label">{activeStay.title}</AppText>
              <AppText color="muted" variant="caption">
                Entrada {formatRosarioDateTime(activeStay.startsAt)} · salida{" "}
                {formatRosarioDateTime(activeStay.endsAt)} · disponibilidad sin
                verificar.
              </AppText>
            </Surface>
          ) : null}

          {mapSection}

          <View accessibilityLiveRegion="polite" style={styles.thread}>
            {messages.map((message) => {
              const messageOptions = (message.optionIds ?? [])
                .map((id) => optionsById.get(id))
                .filter((option): option is ParkingOption => Boolean(option));
              const isAssistant = message.role === "assistant";
              return (
                <View
                  key={message.id}
                  style={[
                    styles.messageGroup,
                    !isAssistant && styles.userMessageGroup,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      isAssistant ? styles.assistantBubble : styles.userBubble,
                      darkMode && isAssistant && styles.assistantBubbleDark,
                    ]}
                  >
                    <AppText
                      color={isAssistant ? "default" : "onPrimary"}
                      style={styles.messageText}
                    >
                      {message.content}
                    </AppText>
                  </View>
                  {isAssistant && message.hostTask ? (
                    <Action
                      label={message.hostTask.label}
                      icon={
                        <AppIcon name="arrow-right" color={colors.onPrimary} />
                      }
                      variant="secondary"
                      onPress={() => {
                        if (message.hostTask?.route === "HostHome")
                          navigation.navigate("HostHome");
                        else if (message.hostTask?.route === "HostSetup")
                          navigation.navigate("HostSetup");
                        else if (message.hostTask?.route === "HostPayouts")
                          navigation.navigate("HostPayouts");
                      }}
                    />
                  ) : null}
                  {isAssistant && message.id !== "welcome" && !voiceMode ? (
                    <AnimatedPressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        speakingMessageId === message.id
                          ? "Detener lectura en voz alta"
                          : "Escuchar respuesta"
                      }
                      onPress={() => toggleSpokenReply(message)}
                      style={({ pressed }) => [
                        styles.listenButton,
                        darkMode && styles.listenButtonDark,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppIcon name="volume" size={16} color={colors.primary} />
                      <AppText color="primary" variant="caption">
                        {speakingMessageId === message.id
                          ? "Detener voz"
                          : "Escuchar respuesta"}
                      </AppText>
                    </AnimatedPressable>
                  ) : null}
                  {message.officialAlertLink ? (
                    <AnimatedPressable
                      accessibilityRole="link"
                      onPress={() =>
                        void Linking.openURL(SMN_ALERTS_URL).catch(() => {})
                      }
                      style={({ pressed }) => [
                        styles.officialLink,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText
                        color="primary"
                        variant="caption"
                        style={styles.officialLinkText}
                      >
                        Consultar alertas oficiales del SMN
                      </AppText>
                      <AppIcon
                        name="arrow-right"
                        size={14}
                        color={colors.primary}
                      />
                    </AnimatedPressable>
                  ) : null}
                  {message.navigationOptionId
                    ? (() => {
                        const navigationOption = optionsById.get(
                          message.navigationOptionId!,
                        );
                        const mapUrl = navigationOption
                          ? getParkingMapUrl(navigationOption)
                          : null;
                        return mapUrl && navigationOption ? (
                          <Action
                            label={`Abrir ${navigationOption.title} en mapas`}
                            icon={
                              <AppIcon name="pin" color={colors.onPrimary} />
                            }
                            onPress={() =>
                              void Linking.openURL(mapUrl).catch(() =>
                                Alert.alert(
                                  "No se pudo abrir la app de mapas",
                                  "Podés consultar la ficha de referencia. Izipark no calcula rutas ni tiempos de llegada.",
                                ),
                              )
                            }
                          />
                        ) : null;
                      })()
                    : null}
                  {message.bookingOptionId
                    ? (() => {
                        const bookingOption = optionsById.get(
                          message.bookingOptionId!,
                        );
                        return bookingOption ? (
                          <Surface style={styles.bookingHandoff}>
                            <AppText
                              color="primary"
                              variant="caption"
                              style={styles.bookingEyebrow}
                            >
                              RESUMEN · TODAVÍA SIN RESERVA
                            </AppText>
                            <AppText variant="label">
                              {bookingOption.title}
                            </AppText>
                            <AppText color="muted" variant="caption">
                              Al confirmar, solo se abre la ficha y su
                              cotización de prueba. El horario, vehículo y
                              precio se revisan allí.
                            </AppText>
                            <Action
                              label="Confirmar y seguir a la estadía"
                              icon={
                                <AppIcon
                                  name="arrow-right"
                                  color={colors.onPrimary}
                                />
                              }
                              onPress={() =>
                                navigation.navigate("ParkingOptionDetail", {
                                  optionId: bookingOption.id,
                                })
                              }
                            />
                          </Surface>
                        ) : null;
                      })()
                    : null}
                  {!activeDestination && messageOptions.length ? (
                    <View style={styles.recommendationGroup}>
                      <CopilotRecommendationCard
                        option={messageOptions[0]!}
                        rank={1}
                        routeSelected={
                          focusedOptionId === messageOptions[0]!.id
                        }
                        savingLocation={
                          savingParkedLocationId === messageOptions[0]!.id
                        }
                        canSaveLocation={isInformationalPlace(
                          messageOptions[0]!,
                        )}
                        onOpenDetail={() =>
                          navigation.navigate("ParkingOptionDetail", {
                            optionId: messageOptions[0]!.id,
                          })
                        }
                        onShowRoute={() =>
                          focusRecommendationOnMap(messageOptions[0]!.id)
                        }
                        onSaveLocation={() =>
                          requestParkedLocationSave(messageOptions[0]!)
                        }
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {!hostMode && extensionEditorVisible && activeStay ? (
            <Surface elevated style={styles.extensionCard}>
              <View style={styles.extensionHeading}>
                <AppText
                  color="primary"
                  variant="caption"
                  style={styles.bookingEyebrow}
                >
                  EXTENSIÓN DE PRUEBA
                </AppText>
                <AppText variant="title">Elegí una nueva salida</AppText>
                <AppText color="muted" variant="caption">
                  {activeStay.title} · salida actual{" "}
                  {formatRosarioDateTime(activeStay.endsAt)}. La extensión se
                  aplica solo después de confirmar este resumen.
                </AppText>
              </View>
              <View style={styles.extensionFields}>
                <TextField
                  label="Nueva fecha de salida"
                  value={extensionEndDate}
                  onChangeText={(value) => {
                    setExtensionEndDate(value);
                    setExtensionQuote(null);
                  }}
                  placeholder="AAAA-MM-DD"
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />
                <TextField
                  label="Nueva hora de salida"
                  value={extensionEndTime}
                  onChangeText={(value) => {
                    setExtensionEndTime(value);
                    setExtensionQuote(null);
                  }}
                  placeholder="HH:MM"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                />
              </View>
              {!extensionQuote ? (
                <Action
                  label={
                    extensionBusy
                      ? "Consultando…"
                      : "Consultar importe de extensión"
                  }
                  onPress={() => void requestExtensionQuote()}
                  disabled={extensionBusy}
                />
              ) : (
                <View
                  style={styles.extensionSummary}
                  accessibilityRole="summary"
                >
                  <View style={styles.extensionSummaryRow}>
                    <AppText variant="label">Salida actual</AppText>
                    <AppText color="muted" variant="caption">
                      {formatRosarioDateTime(extensionQuote.currentEndsAt)}
                    </AppText>
                  </View>
                  <View style={styles.extensionSummaryRow}>
                    <AppText variant="label">Nueva salida</AppText>
                    <AppText color="primary" variant="label">
                      {formatRosarioDateTime(extensionQuote.quote.endsAt)}
                    </AppText>
                  </View>
                  {extensionQuote.quote.components.map((component) => (
                    <AppText
                      key={component.code}
                      color="muted"
                      variant="caption"
                    >
                      {component.label}
                    </AppText>
                  ))}
                  <View style={styles.extensionSummaryRow}>
                    <AppText variant="bodyStrong">Importe simulado</AppText>
                    <AppText variant="title">
                      {formatArs(
                        extensionQuote.quote.components.find(
                          (part) => part.kind === "charge",
                        )?.amountMinor ?? 0,
                      )}
                    </AppText>
                  </View>
                  <AppText color="muted" variant="caption">
                    La disponibilidad no está verificada. La tarjeta solo se usa
                    para simular la aprobación; no hay cobro real.
                  </AppText>
                  {stayPaymentMethods.length ? (
                    <View style={styles.extensionPaymentMethods}>
                      <AppText variant="label">Tarjeta de prueba</AppText>
                      {stayPaymentMethods.map((method) => (
                        <Pressable
                          key={method.id}
                          accessibilityRole="radio"
                          accessibilityState={{
                            selected: method.id === selectedStayPaymentMethodId,
                          }}
                          onPress={() =>
                            setSelectedStayPaymentMethodId(method.id)
                          }
                          style={[
                            styles.extensionPaymentMethod,
                            method.id === selectedStayPaymentMethodId &&
                              styles.extensionPaymentMethodSelected,
                          ]}
                        >
                          <AppIcon
                            name="payment-card"
                            size={17}
                            color={colors.primary}
                          />
                          <AppText color="primary" variant="caption">
                            {method.alias} · {method.brand} ••••{" "}
                            {method.lastFour}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.extensionNoPayment}>
                      <AppText color="muted" variant="caption">
                        Agregá una tarjeta de prueba en Mi cuenta para simular
                        la extensión.
                      </AppText>
                      <Action
                        label="Ir a Mi cuenta"
                        variant="secondary"
                        onPress={() => navigation.navigate("AccountHome")}
                      />
                      <Action
                        label="Actualizar tarjetas"
                        variant="secondary"
                        onPress={() => void refreshStayPaymentMethods()}
                      />
                    </View>
                  )}
                  <Action
                    label={
                      extensionBusy
                        ? "Aplicando…"
                        : "Confirmar extensión de prueba"
                    }
                    onPress={() => void confirmExtension()}
                    disabled={extensionBusy || stayPaymentMethods.length === 0}
                  />
                  <Action
                    label="Cambiar horario"
                    variant="secondary"
                    onPress={() => setExtensionQuote(null)}
                    disabled={extensionBusy}
                  />
                </View>
              )}
              {extensionError ? (
                <AppText
                  color="accent"
                  variant="caption"
                  accessibilityRole="alert"
                >
                  {extensionError}
                </AppText>
              ) : null}
              <Action
                label="Cancelar extensión"
                variant="secondary"
                onPress={() => {
                  setExtensionEditorVisible(false);
                  setExtensionQuote(null);
                  setExtensionError("");
                }}
                disabled={extensionBusy}
              />
            </Surface>
          ) : null}

          {!activeDestination &&
          !voiceMode &&
          !messages.some((message) => message.role === "user") &&
          (hostMode || frequentDestinations.length > 0) ? (
            <View
              style={[
                styles.suggestionsCard,
                darkMode && styles.suggestionsCardDark,
              ]}
            >
              <View style={styles.suggestionsHeading}>
                <View
                  style={[
                    styles.suggestionsIcon,
                    darkMode && styles.suggestionsIconDark,
                  ]}
                >
                  <AppIcon
                    name={hostMode ? "info" : "pin"}
                    size={16}
                    color={darkMode ? darkColors.primary : colors.primary}
                  />
                </View>
                <View style={styles.suggestionsTitleGroup}>
                  <AppText variant="label">
                    {hostMode
                      ? "Preguntas rápidas"
                      : frequentDestinations[0]?.activityCount &&
                          frequentDestinations[0].activityCount > 1
                        ? "Tus destinos más frecuentes"
                        : "Retomar un destino reciente"}
                  </AppText>
                  <AppText color="muted" variant="caption">
                    {hostMode
                      ? "Sobre tus publicaciones y próximos pasos"
                      : "Según tus chats, estadías y lugares guardados este mes"}
                  </AppText>
                </View>
              </View>
              <View
                style={[
                  styles.suggestionChips,
                  hostMode && styles.hostSuggestionChips,
                ]}
              >
                {hostMode
                  ? [
                      "¿Qué tengo pendiente?",
                      "¿En qué estado está mi garage?",
                      "¿Qué significa la revisión?",
                    ].map((prompt) => (
                      <AnimatedPressable
                        key={prompt}
                        accessibilityRole="button"
                        onPress={() => handleUserMessage(prompt)}
                        style={({ pressed }) => [
                          styles.suggestionChip,
                          styles.hostQuickPromptChip,
                          darkMode && styles.suggestionChipDark,
                          pressed && styles.pressed,
                        ]}
                      >
                        <AppIcon name="info" size={14} color={colors.primary} />
                        <AppText
                          color="primary"
                          variant="caption"
                          numberOfLines={2}
                        >
                          {prompt}
                        </AppText>
                      </AnimatedPressable>
                    ))
                  : frequentDestinations.map(
                      ({ destination, activityCount }) => (
                        <AnimatedPressable
                          key={destination.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Volver a buscar estacionamiento cerca de ${destination.name}`}
                          onPress={() =>
                            handleUserMessage(
                              `Buscá estacionamiento cerca de ${destination.name}`,
                            )
                          }
                          style={({ pressed }) => [
                            styles.suggestionChip,
                            styles.hostSuggestionChip,
                            darkMode && styles.suggestionChipDark,
                            pressed && styles.pressed,
                          ]}
                        >
                          <AppIcon
                            name="pin"
                            size={15}
                            color={
                              darkMode ? darkColors.primary : colors.primary
                            }
                          />
                          <View style={styles.frequentDestinationCopy}>
                            <AppText
                              color="primary"
                              variant="caption"
                              style={styles.frequentDestinationTitle}
                            >
                              {destination.name}
                            </AppText>
                            <AppText
                              color="muted"
                              variant="caption"
                              style={styles.frequentDestinationMeta}
                            >
                              {activityCount > 1
                                ? `${activityCount} actividades recientes · Volver a buscar`
                                : "Actividad reciente · Volver a buscar"}
                            </AppText>
                          </View>
                          <AppIcon
                            name="arrow-right"
                            size={16}
                            color={
                              darkMode ? darkColors.primary : colors.primary
                            }
                          />
                        </AnimatedPressable>
                      ),
                    )}
              </View>
            </View>
          ) : null}
        </Screen>
      </KeyboardAvoidingView>
    </View>
  );
}

function VoiceWaveform({
  activity,
}: {
  activity: "listening" | "speaking" | "thinking" | "idle";
}) {
  const reduceMotion = useReducedMotion();
  const bars = useRef(
    Array.from({ length: 7 }, () => new Animated.Value(0.22)),
  ).current;

  useEffect(() => {
    bars.forEach((bar) => {
      bar.stopAnimation();
      bar.setValue(activity === "idle" ? 0.22 : 0.35);
    });
    if (activity === "idle" || reduceMotion) return;

    const duration = activity === "speaking" ? 190 : 290;
    const loops = bars.map((bar, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay((index % 4) * 55),
          Animated.timing(bar, {
            toValue: 0.5 + ((index + 1) % 4) * 0.13,
            duration,
            useNativeDriver: true,
          }),
          Animated.timing(bar, {
            toValue: 0.16 + (index % 3) * 0.05,
            duration,
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [activity, bars, reduceMotion]);

  const color =
    activity === "speaking"
      ? "#FFFFFF"
      : activity === "listening"
        ? "#A7F3C0"
        : "#C8E6D4";

  return (
    <View
      accessibilityLabel={
        activity === "listening"
          ? "Ondas de escucha activas"
          : activity === "speaking"
            ? "Copilot está hablando"
            : activity === "thinking"
              ? "Copilot está procesando"
              : "Voz inactiva"
      }
      accessibilityLiveRegion="polite"
      style={styles.waveform}
    >
      {bars.map((bar, index) => (
        <Animated.View
          key={index}
          style={[
            styles.waveformBar,
            {
              backgroundColor: color,
              transform: [{ scaleY: bar }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1 },
  keyboardAvoider: { flex: 1 },
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  backButton: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  backButtonDark: {
    borderColor: darkColors.accent,
    backgroundColor: darkColors.surface,
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  finishButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  finishButtonDark: { backgroundColor: darkColors.primaryMuted },
  finishText: {
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.78,
  },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    borderColor: colors.resultCardBorder,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
  },
  statusIcon: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  statusCopy: {
    flex: 1,
    gap: 3,
  },
  hostContextCard: {
    gap: spacing.md,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  hostContextHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  waveform: {
    width: 42,
    height: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginLeft: spacing.xs,
  },
  waveformBar: {
    width: 3,
    height: 30,
    borderRadius: radii.full,
  },
  thread: {
    gap: spacing.lg,
  },
  recommendationGroup: {
    gap: spacing.xs,
  },
  mapSection: {
    gap: spacing.md,
  },
  mapHeading: {
    gap: spacing.xs,
  },
  mapRouteStatus: {
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  mapRouteStatusDark: {
    backgroundColor: darkColors.surfaceMuted,
  },
  mapTrafficNotice: {
    color: colors.accent,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
  },
  mapTrafficNoticeDark: {
    color: darkColors.accent,
  },
  activeStayContext: {
    gap: spacing.xs,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  activeStayTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  activeStayEyebrow: { fontWeight: "800", letterSpacing: 0.7 },
  extensionCard: {
    gap: spacing.md,
    borderColor: colors.primary,
    backgroundColor: colors.resultCard,
  },
  extensionHeading: { gap: spacing.xs },
  extensionFields: { gap: spacing.md },
  extensionSummary: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  extensionSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  extensionPaymentMethods: { gap: spacing.sm },
  extensionPaymentMethod: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  extensionPaymentMethodSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  extensionNoPayment: { gap: spacing.sm },
  messageGroup: {
    alignItems: "flex-start",
    gap: spacing.md,
  },
  userMessageGroup: {
    alignItems: "flex-end",
  },
  bubble: {
    maxWidth: "92%",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderRadius: 20,
  },
  assistantBubble: {
    borderColor: colors.resultCardBorder,
    borderBottomLeftRadius: 6,
    backgroundColor: colors.surface,
  },
  assistantBubbleDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  userBubble: {
    borderColor: colors.primary,
    borderBottomRightRadius: 6,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.primary,
  },
  messageText: {
    lineHeight: 22,
  },
  bookingHandoff: {
    width: "100%",
    gap: spacing.sm,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  bookingEyebrow: { fontWeight: "800", letterSpacing: 0.7 },
  officialLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  officialLinkText: {
    textDecorationLine: "underline",
    fontWeight: "700",
  },
  suggestions: {
    gap: spacing.sm,
  },
  suggestionsCard: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  suggestionsCardDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  suggestionsHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  suggestionsIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  suggestionsIconDark: {
    backgroundColor: darkColors.primaryMuted,
  },
  suggestionsTitleGroup: {
    flex: 1,
    gap: 2,
  },
  suggestionChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.sm,
  },
  hostSuggestionChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.sm,
  },
  hostQuickPromptChip: {
    width: "48%",
    minHeight: 42,
    justifyContent: "flex-start",
    borderRadius: radii.md,
  },
  hostSuggestionChip: {
    width: "100%",
    justifyContent: "flex-start",
  },
  frequentDestinationCopy: { flex: 1, gap: 1 },
  frequentDestinationTitle: { fontWeight: "800" },
  frequentDestinationMeta: { fontSize: 10, lineHeight: 13 },
  destinationSuggestionChip: {
    width: "48%",
    justifyContent: "flex-start",
  },
  suggestionChip: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  suggestionChipDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  voiceControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  voiceButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  voiceButtonDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.surfaceMuted,
  },
  voiceButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  voiceButtonActiveDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primary,
  },
  voiceButtonLabel: {
    fontWeight: "700",
  },
  listenButton: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  listenButtonDark: {
    backgroundColor: darkColors.surfaceMuted,
  },
  composerDock: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  micHelpButton: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  composerDockDark: {
    backgroundColor: darkColors.background,
    borderTopColor: darkColors.border,
  },
  composer: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 26,
    backgroundColor: colors.surface,
  },
  composerDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  composerInput: {
    minHeight: 40,
    maxHeight: 104,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  composerInputDark: {
    color: darkColors.text,
  },
  composerBottomRow: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  composerPrivacy: {
    flex: 1,
  },
  composerVoiceStatus: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  composerVoiceLabel: {
    flex: 1,
  },
  composerIconButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  composerIconButtonDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  composerSendButton: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  composerSendButtonDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primary,
  },
  composerSendDisabled: {
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surfaceMuted,
  },
  composerSendDisabledDark: {
    borderColor: darkColors.surfaceMuted,
    backgroundColor: darkColors.surfaceMuted,
  },
});
