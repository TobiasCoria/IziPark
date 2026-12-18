import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from "lucide-react-native";

import {
  Action,
  AnimatedPressable,
  AppIcon,
  AppText,
  TextField,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { useAppExperience } from "./AppExperience";
import { darkColors } from "../theme/tokens";

export interface DestinationPickerSuggestion {
  id: string;
  name: string;
  address?: string;
  placeId?: string;
  sessionToken?: string;
}

interface WhereToCardProps {
  query: string;
  hasResults: boolean;
  suggestions: readonly DestinationPickerSuggestion[];
  suggestionLabel?: string;
  suggestionMessage?: string;
  onChangeText: (value: string) => void;
  onSearch: () => void;
  onCopilot: () => void;
  onSelectSuggestion: (suggestion: DestinationPickerSuggestion) => void;
  onWeatherUpdate?: (summary: WeatherSummary) => void;
  voiceState?: "idle" | "starting" | "listening";
  voiceStatus?: string | null;
  suggestionsLoading?: boolean;
  compact?: boolean;
}

const ROSARIO_TIME_ZONE = "America/Argentina/Buenos_Aires";
const ROSARIO_FALLBACK = { latitude: -32.9468, longitude: -60.6393 };
const WEATHER_REFRESH_MS = 15 * 60 * 1000;
const WEATHER_FORECAST_HOURS = 6;

interface WeatherReading {
  temperature: number;
  code: number;
  isDay: boolean;
  hailForecast: boolean;
}

interface WeatherResponse {
  current?: {
    temperature_2m?: unknown;
    weather_code?: unknown;
    is_day?: unknown;
  };
  hourly?: {
    time?: unknown;
    weather_code?: unknown;
  };
}

export type WeatherAlert = {
  tone: "warning" | "danger";
  title: string;
  message: string;
};

export interface WeatherSummary {
  temperature: number | null;
  code?: number;
  isDay: boolean;
  label: string;
  alert: WeatherAlert | null;
}

export function WhereToCard({
  query,
  hasResults,
  suggestions,
  suggestionLabel,
  suggestionMessage,
  onChangeText,
  onSearch,
  onCopilot,
  onSelectSuggestion,
  onWeatherUpdate,
  voiceState = "idle",
  voiceStatus = null,
  suggestionsLoading = false,
  compact = false,
}: WhereToCardProps) {
  const { profileName, deviceLocation, darkMode } = useAppExperience();
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherReading | null>(null);
  const [weatherUnavailable, setWeatherUnavailable] = useState(false);
  const greeting = profileName.trim()
    ? `¿A dónde vamos, ${profileName.trim()}?`
    : "¿A dónde vamos?";

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;

    const updateWeather = async () => {
      try {
        const coordinates = deviceLocation ?? ROSARIO_FALLBACK;
        const url = new URL("https://api.open-meteo.com/v1/forecast");
        url.searchParams.set("latitude", String(coordinates.latitude));
        url.searchParams.set("longitude", String(coordinates.longitude));
        url.searchParams.set("current", "temperature_2m,is_day,weather_code");
        url.searchParams.set("hourly", "weather_code");
        url.searchParams.set("forecast_days", "1");
        url.searchParams.set("timezone", ROSARIO_TIME_ZONE);
        const response = await fetch(url);
        if (!response.ok) throw new Error("Weather request failed");
        const data = (await response.json()) as WeatherResponse;
        const current = data.current;
        const hourlyTimes = Array.isArray(data.hourly?.time)
          ? (data.hourly.time as unknown[])
          : [];
        const hourlyCodes = Array.isArray(data.hourly?.weather_code)
          ? (data.hourly.weather_code as unknown[])
          : [];
        const nowMs = Date.now();
        const hailForecast = hourlyTimes.some((time, index) => {
          const forecastMs = typeof time === "string" ? Date.parse(time) : NaN;
          const code = hourlyCodes[index];
          return (
            forecastMs >= nowMs &&
            forecastMs <= nowMs + WEATHER_FORECAST_HOURS * 60 * 60 * 1000 &&
            (code === 96 || code === 99)
          );
        });
        if (
          typeof current?.temperature_2m !== "number" ||
          typeof current.weather_code !== "number" ||
          typeof current.is_day !== "number"
        ) {
          throw new Error("Weather response is incomplete");
        }
        if (active) {
          setWeather({
            temperature: Math.round(current.temperature_2m),
            code: current.weather_code,
            isDay: current.is_day === 1,
            hailForecast,
          });
          setWeatherUnavailable(false);
        }
      } catch {
        if (active) setWeatherUnavailable(true);
      }
    };

    void updateWeather();
    const timer = setInterval(() => void updateWeather(), WEATHER_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [deviceLocation]);

  const time = new Intl.DateTimeFormat("es-AR", {
    ...(deviceLocation ? {} : { timeZone: ROSARIO_TIME_ZONE }),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const weatherLabel = weather
    ? describeWeather(weather.code, weather.isDay)
    : weatherUnavailable
      ? "Clima no disponible"
      : "Actualizando clima…";
  const alert = weather
    ? describeWeatherAlert(weather.code, weather.hailForecast)
    : null;
  const alertTone = alert?.tone;
  const alertTitle = alert?.title;
  const alertMessage = alert?.message;
  useEffect(() => {
    onWeatherUpdate?.({
      temperature: weather?.temperature ?? null,
      code: weather?.code,
      isDay: weather?.isDay ?? true,
      label: weatherLabel,
      alert:
        alertTone && alertTitle && alertMessage
          ? { tone: alertTone, title: alertTitle, message: alertMessage }
          : null,
    });
  }, [
    onWeatherUpdate,
    weather?.temperature,
    weather?.code,
    weather?.isDay,
    weatherLabel,
    alertTone,
    alertTitle,
    alertMessage,
  ]);
  const alertAppearance =
    alert?.tone === "danger"
      ? {
          surface: darkMode ? darkColors.dangerSurface : colors.dangerSurface,
          border: darkMode ? darkColors.dangerBorder : colors.dangerBorder,
          text: darkMode ? darkColors.danger : colors.danger,
        }
      : alert
        ? {
            surface: darkMode
              ? darkColors.warningSurface
              : colors.warningSurface,
            border: darkMode ? darkColors.warningBorder : colors.warningBorder,
            text: darkMode ? darkColors.accent : colors.accent,
          }
        : null;

  if (compact) {
    return (
      <View style={[styles.compactCard, darkMode && styles.compactCardDark]}>
        <View style={styles.compactHudHeader}>
          <View style={styles.compactHudTitle}>
            <AppIcon
              name="locate"
              size={14}
              color={darkMode ? darkColors.primaryText : colors.primary}
            />
            <AppText
              color="muted"
              variant="caption"
              style={styles.compactHudLabel}
            >
              BUSCADOR DE DESTINO
            </AppText>
          </View>
          <View
            style={[
              styles.compactHudRail,
              darkMode && styles.compactHudRailDark,
            ]}
          >
            <View
              style={[
                styles.compactHudRailActive,
                darkMode && styles.compactHudRailActiveDark,
              ]}
            />
            <View
              style={[
                styles.compactHudRailSegment,
                darkMode && styles.compactHudRailSegmentDark,
              ]}
            />
            <View
              style={[
                styles.compactHudRailSegment,
                darkMode && styles.compactHudRailSegmentDark,
              ]}
            />
          </View>
        </View>
        <View style={styles.compactSearchRow}>
          <View style={styles.compactSearchField}>
            <TextField
              accessibilityHint="Ingresá o decí un lugar para buscar estacionamientos en el mapa"
              autoCapitalize="words"
              autoCorrect={false}
              label={hasResults ? "DESTINO ACTIVO" : "DIRECCIÓN O LUGAR"}
              leadingIcon={
                <AppIcon
                  name="search"
                  size={18}
                  color={darkMode ? darkColors.primaryText : colors.primary}
                />
              }
              trailingAction={
                <AnimatedPressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    voiceState === "listening"
                      ? "Detener control por voz del mapa"
                      : "Hablar para controlar el mapa"
                  }
                  accessibilityHint="Escucha tus indicaciones y controla este mapa sin abrir el chat de Copilot."
                  accessibilityState={{
                    busy: voiceState === "starting",
                    selected: voiceState === "listening",
                  }}
                  onPress={onCopilot}
                  style={({ pressed }) => [
                    styles.compactMicButton,
                    darkMode && styles.compactMicButtonDark,
                    voiceState === "listening" && styles.compactMicListening,
                    voiceState === "listening" &&
                      darkMode &&
                      styles.compactMicListeningDark,
                    voiceState === "starting" && styles.compactMicStarting,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon
                    name={voiceState === "listening" ? "close" : "microphone"}
                    size={19}
                    color={
                      voiceState === "listening"
                        ? colors.danger
                        : darkMode
                          ? darkColors.primaryText
                          : colors.onPrimary
                    }
                  />
                  {voiceState === "listening" ? (
                    <View style={styles.compactMicLiveDot} />
                  ) : null}
                </AnimatedPressable>
              }
              onChangeText={onChangeText}
              onLeadingIconPress={onSearch}
              onSubmitEditing={onSearch}
              placeholder="¿A dónde vamos?"
              returnKeyType="search"
              value={query}
            />
          </View>
        </View>
        {voiceStatus ? (
          <AppText
            color={voiceState === "listening" ? "primary" : "muted"}
            variant="caption"
            numberOfLines={2}
            style={styles.compactVoiceStatus}
          >
            {voiceStatus}
          </AppText>
        ) : null}
        {suggestions.length > 0 ? (
          <View style={styles.compactSuggestions}>
            <AppText
              color="muted"
              variant="caption"
              style={styles.compactKicker}
            >
              {suggestionLabel ??
                (hasResults ? "CAMBIAR DESTINO" : "SUGERENCIAS")}
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.compactSuggestionRow}
            >
              {suggestions.map((destination) => (
                <AnimatedPressable
                  key={destination.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Buscar estacionamiento cerca de ${destination.name}`}
                  onPress={() => onSelectSuggestion(destination)}
                  style={({ pressed }) => [
                    styles.compactSuggestion,
                    darkMode && styles.compactSuggestionDark,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon
                    name="pin"
                    size={14}
                    color={darkMode ? darkColors.primaryText : colors.accent}
                  />
                  <View style={styles.compactSuggestionCopy}>
                    <AppText
                      color="default"
                      variant="caption"
                      numberOfLines={1}
                      style={styles.compactSuggestionText}
                    >
                      {destination.name}
                    </AppText>
                    {destination.address ? (
                      <AppText
                        color="muted"
                        variant="caption"
                        numberOfLines={1}
                        style={styles.compactSuggestionAddress}
                      >
                        {destination.address}
                      </AppText>
                    ) : null}
                  </View>
                </AnimatedPressable>
              ))}
            </ScrollView>
            {suggestionsLoading ? (
              <AppText color="muted" variant="caption">
                Buscando direcciones…
              </AppText>
            ) : null}
          </View>
        ) : suggestionMessage ? (
          <AppText color="muted" variant="caption">
            {suggestionMessage}
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <View
      accessibilityLabel={`${greeting} Hora local ${time}${deviceLocation ? " en tu ubicación" : " en Rosario, Santa Fe"}. ${weather ? `${weather.temperature} grados, ${weatherLabel}.` : weatherLabel}`}
      style={[
        styles.card,
        darkMode && {
          backgroundColor: darkColors.primaryPressed,
          borderColor: darkColors.primary,
        },
      ]}
    >
      <View style={styles.greetingRow}>
        <View style={styles.icon}>
          <AppIcon name="pin" size={20} color={colors.onPrimary} />
        </View>
        <View style={styles.copy}>
          <AppText color="onPrimary" variant="label">
            {greeting}
          </AppText>
          <AppText color="onPrimaryMuted" variant="caption">
            Tu próximo lugar para estacionar empieza acá.
          </AppText>
        </View>
        <View style={styles.routeSignal}>
          <View style={styles.signalDot} />
          <View style={styles.signalLine} />
          <View style={[styles.signalDot, styles.signalDotEnd]} />
        </View>
      </View>

      <View style={styles.widgetRow}>
        <View style={styles.locationBlock}>
          <AppText
            color="onPrimaryMuted"
            variant="caption"
            style={styles.kicker}
          >
            {deviceLocation ? "TU UBICACIÓN" : "ROSARIO, SANTA FE"}
          </AppText>
          <AppText color="onPrimary" variant="title" style={styles.clock}>
            {time}
          </AppText>
          <AppText color="onPrimaryMuted" variant="caption">
            Hora local
          </AppText>
        </View>
        <View style={styles.separator} />
        <WeatherGlyph
          darkMode={darkMode}
          code={weather?.code}
          isDay={weather?.isDay ?? true}
        />
        <View style={styles.weatherCopy}>
          <AppText color="onPrimary" variant="title" style={styles.temperature}>
            {weather ? `${weather.temperature}°` : "—°"}
          </AppText>
          <AppText color="onPrimaryMuted" variant="caption" numberOfLines={1}>
            {weatherLabel}
          </AppText>
        </View>
      </View>

      {alert ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.alert,
            alertAppearance && {
              backgroundColor: alertAppearance.surface,
              borderColor: alertAppearance.border,
            },
          ]}
        >
          <AppIcon
            name="info"
            size={18}
            color={alertAppearance?.text ?? colors.accent}
          />
          <View style={styles.alertCopy}>
            <AppText
              variant="label"
              style={
                alertAppearance ? { color: alertAppearance.text } : undefined
              }
            >
              {alert.title}
            </AppText>
            <AppText
              variant="caption"
              style={
                alertAppearance ? { color: alertAppearance.text } : undefined
              }
            >
              {alert.message}
            </AppText>
          </View>
        </View>
      ) : null}

      <View style={[styles.searchArea, darkMode && styles.searchAreaDark]}>
        <TextField
          accessibilityHint="Ingresá un lugar o dirección para buscar estacionamiento"
          autoCapitalize="words"
          autoCorrect={false}
          label={hasResults ? "CAMBIAR DESTINO" : "¿A DÓNDE VAS?"}
          leadingIcon={
            <AppIcon
              name="pin"
              size={18}
              color={darkMode ? darkColors.primaryText : colors.primary}
            />
          }
          onChangeText={onChangeText}
          onSubmitEditing={onSearch}
          placeholder="Monumento a la Bandera"
          returnKeyType="search"
          value={query}
        />
        {suggestions.length ? (
          <View style={styles.suggestedDestinations}>
            <AppText
              color="muted"
              variant="caption"
              style={styles.suggestedLabel}
            >
              {suggestionLabel ??
                (hasResults ? "CAMBIAR DESTINO" : "DESTINOS SUGERIDOS")}
            </AppText>
            <View style={styles.suggestionList}>
              {suggestions.map((destination) => (
                <AnimatedPressable
                  key={destination.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Buscar estacionamiento cerca de ${destination.name}`}
                  onPress={() => onSelectSuggestion(destination)}
                  style={({ pressed }) => [
                    styles.suggestionChip,
                    darkMode && styles.suggestionChipDark,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.suggestionIcon,
                      darkMode && styles.suggestionIconDark,
                    ]}
                  >
                    <AppIcon name="pin" size={13} color={colors.primary} />
                  </View>
                  <AppText
                    color="primary"
                    variant="caption"
                    numberOfLines={1}
                    style={styles.suggestionText}
                  >
                    {destination.name}
                  </AppText>
                  <AppIcon
                    name="arrow-right"
                    size={13}
                    color={colors.primary}
                  />
                </AnimatedPressable>
              ))}
            </View>
          </View>
        ) : null}
        {suggestionMessage ? (
          <AppText color="muted" variant="caption">
            {suggestionMessage}
          </AppText>
        ) : null}
        <Action
          accessibilityHint="Busca opciones de estacionamiento cerca del destino"
          icon={<AppIcon name="search" color={colors.onPrimary} />}
          label={hasResults ? "Actualizar búsqueda" : "Buscar estacionamiento"}
          onPress={onSearch}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hablar con Copilot"
          accessibilityHint="Abre Copilot y activa la conversación por voz"
          onPress={onCopilot}
          style={({ pressed }) => [
            styles.copilotLink,
            darkMode && styles.copilotLinkDark,
            pressed && styles.copilotPressed,
          ]}
        >
          <View style={styles.copilotMark}>
            <AppIcon name="microphone" size={20} color={colors.onPrimary} />
            <View style={styles.copilotSignalDot} />
            <View style={styles.copilotWave}>
              <View style={[styles.copilotWaveBar, styles.waveShort]} />
              <View style={styles.copilotWaveBar} />
              <View style={[styles.copilotWaveBar, styles.waveShort]} />
            </View>
          </View>
          <View style={styles.copilotCopy}>
            <AppText
              color="onPrimary"
              variant="label"
              numberOfLines={1}
              style={styles.copilotText}
            >
              Hablar con Copilot
            </AppText>
            <AppText color="onPrimaryMuted" variant="caption" numberOfLines={1}>
              Te ayuda a elegir dónde estacionar
            </AppText>
          </View>
        </Pressable>
      </View>
      <AppText color="onPrimaryMuted" variant="caption">
        Demo de Rosario · datos de mapa y ejemplos; disponibilidad y precios sin
        confirmar.
      </AppText>

      <View style={styles.sourceLinks}>
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            void Linking.openURL("https://open-meteo.com/").catch(() => {})
          }
        >
          <AppText color="onPrimaryMuted" variant="caption">
            {deviceLocation
              ? "Pronóstico de tu ubicación"
              : "Pronóstico de Rosario"}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            void Linking.openURL("https://ws2.smn.gob.ar/alertas").catch(
              () => {},
            )
          }
        >
          <AppText color="onPrimaryMuted" variant="caption">
            Ver alertas meteorológicas ↗
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

export function WeatherGlyph({
  code,
  isDay,
  compact = false,
  darkMode,
}: {
  code?: number;
  isDay: boolean;
  compact?: boolean;
  darkMode: boolean;
}) {
  const Icon = weatherIconForCode(code, isDay);
  const color =
    code === undefined
      ? darkMode && compact
        ? "#CED8D0"
        : "#718078"
      : code === 0
        ? "#E5A928"
        : [95, 96, 97, 99].includes(code)
          ? "#D58A22"
          : [
                51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81,
                82, 85, 86,
              ].includes(code)
            ? "#6D9FBE"
            : compact
              ? darkMode
                ? "#D5DED7"
                : "#63736A"
              : "#F3F8F4";

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.weatherGlyph,
        compact && styles.weatherGlyphCompact,
        compact && darkMode && styles.weatherGlyphCompactDark,
      ]}
    >
      <Icon size={compact ? 30 : 28} color={color} strokeWidth={2.35} />
    </View>
  );
}

function weatherIconForCode(code: number | undefined, isDay: boolean) {
  if (code === undefined) return Cloud;
  if (code === 0) return isDay ? Sun : Moon;
  if ([1, 2].includes(code)) return isDay ? CloudSun : Cloud;
  if ([45, 48].includes(code)) return CloudFog;
  if ([51, 53, 55, 56, 57].includes(code)) return CloudDrizzle;
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return CloudRain;
  if ([71, 73, 75, 77, 85, 86].includes(code)) return CloudSnow;
  if ([96, 99].includes(code)) return CloudHail;
  if ([95, 97].includes(code)) return CloudLightning;
  return Cloud;
}

function describeWeather(code: number, isDay: boolean) {
  if (code === 0) return isDay ? "Despejado" : "Cielo despejado";
  if (code === 1) return "Mayormente despejado";
  if (code === 2) return "Parcialmente nublado";
  if (code === 3) return "Nublado";
  if (code === 45 || code === 48) return "Neblina";
  if ([51, 53, 55, 56, 57].includes(code)) return "Llovizna";
  if ([61, 63].includes(code)) return "Lluvia";
  if (code === 65) return "Lluvia intensa";
  if ([66, 67].includes(code)) return "Lluvia helada";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Nieve";
  if ([80, 81, 82].includes(code)) return "Chaparrones";
  if ([95, 97].includes(code)) return "Tormenta";
  if (code === 96) return "Tormenta y granizo";
  if (code === 99) return "Tormenta y granizo fuerte";
  return "Condición variable";
}

function describeWeatherAlert(
  code: number,
  hailForecast: boolean,
): WeatherAlert | null {
  if (code === 96 || code === 99 || hailForecast) {
    return {
      tone: "warning",
      title:
        hailForecast && code !== 96 && code !== 99
          ? "Posible granizo previsto"
          : "Granizo en el pronóstico",
      message:
        hailForecast && code !== 96 && code !== 99
          ? `Se prevé dentro de ${WEATHER_FORECAST_HOURS} h. Es un pronóstico, no una alerta oficial.`
          : "Es un pronóstico, no una alerta oficial.",
    };
  }
  if ([66, 67].includes(code)) {
    return {
      tone: "danger",
      title: "Lluvia helada prevista",
      message:
        "Pronóstico; no es una alerta oficial. Puede reducir la adherencia.",
    };
  }
  if ([65, 82, 95, 97].includes(code)) {
    return {
      tone: "warning",
      title: "Fenómeno intenso previsto",
      message:
        "Pronóstico; no es una alerta oficial. Revisá las alertas antes de viajar.",
    };
  }
  return null;
}

const styles = StyleSheet.create({
  compactCard: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.lg,
    backgroundColor: "rgba(255,255,255,0.96)",
  },
  compactCardDark: {
    backgroundColor: "rgba(16,20,42,0.96)",
    borderColor: darkColors.border,
  },
  compactHudHeader: {
    minHeight: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  compactHudTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  compactHudLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  compactHudRail: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 3,
  },
  compactHudRailDark: { opacity: 0.9 },
  compactHudRailActive: {
    width: 28,
    height: 3,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  compactHudRailActiveDark: { backgroundColor: darkColors.accent },
  compactHudRailSegment: {
    width: 7,
    height: 3,
    borderRadius: radii.full,
    backgroundColor: colors.border,
  },
  compactHudRailSegmentDark: { backgroundColor: darkColors.border },
  compactSearchRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  compactSearchField: { flex: 1, minWidth: 0 },
  compactMicButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    elevation: 2,
  },
  compactMicButtonDark: {
    backgroundColor: darkColors.primaryMuted,
    borderColor: darkColors.accent,
  },
  compactMicListening: {
    backgroundColor: colors.dangerSurface,
    borderColor: colors.dangerBorder,
  },
  compactMicListeningDark: {
    backgroundColor: darkColors.dangerSurface,
    borderColor: darkColors.dangerBorder,
  },
  compactMicStarting: { opacity: 0.68 },
  compactMicLiveDot: {
    position: "absolute",
    right: 1,
    bottom: 1,
    width: 9,
    height: 9,
    borderWidth: 1.5,
    borderColor: colors.surface,
    borderRadius: radii.full,
    backgroundColor: colors.danger,
  },
  compactVoiceStatus: { paddingHorizontal: spacing.xs, fontWeight: "700" },
  compactWeatherRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 36,
  },
  compactWeatherCopy: { flex: 1, minWidth: 0, gap: 2 },
  compactHeadline: { fontSize: 13, lineHeight: 17, fontWeight: "700" },
  compactKicker: { fontSize: 10, letterSpacing: 0.8, fontWeight: "700" },
  compactOfficialButton: {
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  compactOfficialButtonDark: { backgroundColor: darkColors.primaryMuted },
  compactOfficialLink: { fontSize: 11, lineHeight: 14, fontWeight: "700" },
  compactAlert: {
    flexDirection: "row",
    gap: spacing.xs,
    alignItems: "center",
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  compactSuggestions: { gap: spacing.xs },
  compactSuggestionRow: { gap: spacing.sm, paddingRight: spacing.xs },
  compactSuggestion: {
    maxWidth: 220,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.resultCard,
  },
  compactSuggestionDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.border,
  },
  compactSuggestionText: { flexShrink: 1 },
  compactSuggestionCopy: { flexShrink: 1, gap: 1 },
  compactSuggestionAddress: { fontSize: 10, lineHeight: 13 },
  compactActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  compactCopilotButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  compactCopilotButtonDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primary,
  },
  compactCopilotText: { fontWeight: "700" },
  card: {
    gap: spacing.lg,
    overflow: "hidden",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryPressed,
  },
  searchArea: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primaryMuted,
    borderRadius: 22,
    backgroundColor: colors.secondarySurface,
  },
  searchAreaDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  suggestedDestinations: {
    gap: spacing.xs,
  },
  suggestedLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.65,
  },
  suggestionList: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  suggestionChip: {
    width: "47%",
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primaryMuted,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  suggestionChipDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  suggestionIcon: {
    width: 23,
    height: 23,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  suggestionIconDark: { backgroundColor: darkColors.primaryMuted },
  suggestionText: {
    flexShrink: 1,
    fontWeight: "700",
  },
  copilotLink: {
    width: "100%",
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 20,
    backgroundColor: colors.primary,
    elevation: 2,
  },
  copilotLinkDark: {
    minHeight: 58,
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primary,
  },
  copilotPressed: {
    backgroundColor: colors.primaryPressed,
    opacity: 0.92,
  },
  copilotMark: {
    width: 46,
    height: 46,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.32)",
    borderRadius: radii.full,
    backgroundColor: colors.primaryPressed,
  },
  copilotSignalDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderWidth: 1.5,
    borderColor: colors.primaryPressed,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  copilotWave: {
    position: "absolute",
    right: 3,
    top: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  copilotWaveBar: {
    width: 2,
    height: 12,
    borderRadius: radii.full,
    backgroundColor: darkColors.onPrimaryMuted,
  },
  waveShort: { height: 7 },
  copilotCopy: {
    flex: 1,
    gap: 3,
  },
  copilotText: { fontWeight: "800" },
  pressed: { opacity: 0.8 },
  greetingRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  icon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  copy: { flex: 1, gap: 2 },
  routeSignal: {
    width: 34,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.85,
    transform: [{ rotate: "-32deg" }],
  },
  signalDot: {
    position: "absolute",
    left: 1,
    width: 8,
    height: 8,
    borderWidth: 2,
    borderColor: colors.accentMuted,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  signalLine: {
    position: "absolute",
    left: 7,
    right: 6,
    height: 2,
    borderRadius: radii.full,
    backgroundColor: colors.onPrimaryMuted,
  },
  signalDotEnd: { left: undefined, right: 1 },
  widgetRow: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: radii.md,
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  locationBlock: { minWidth: 94, gap: 1 },
  kicker: { fontSize: 10, fontWeight: "700", letterSpacing: 0.6 },
  clock: { fontSize: 27, lineHeight: 31, letterSpacing: -0.6 },
  separator: {
    width: 1,
    height: 48,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  weatherGlyph: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  weatherGlyphCompact: {
    width: 32,
    height: 32,
    backgroundColor: "#EAF1EC",
  },
  weatherGlyphCompactDark: { backgroundColor: "#2A3A30" },
  weatherCopy: { flex: 1, minWidth: 0, gap: 1 },
  temperature: { fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  alert: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  alertCopy: { flex: 1, gap: 1 },
  sourceLinks: {
    alignItems: "flex-end",
    gap: spacing.xs,
    paddingVertical: 2,
  },
});
