import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";

import { AppIcon, AppText } from "../components";
import { colors, radii, spacing } from "../theme";
import { useAppExperience } from "./AppExperience";

const ROSARIO_TIME_ZONE = "America/Argentina/Buenos_Aires";
const WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=-32.9468&longitude=-60.6393&current=temperature_2m,apparent_temperature,is_day,weather_code&timezone=America%2FArgentina%2FBuenos_Aires";
const WEATHER_REFRESH_MS = 15 * 60 * 1000;

interface WeatherReading {
  temperature: number;
  code: number;
  isDay: boolean;
}

interface WeatherResponse {
  current?: {
    temperature_2m?: unknown;
    weather_code?: unknown;
    is_day?: unknown;
  };
}

type WeatherAlert = {
  tone: "warning" | "danger";
  title: string;
  message: string;
};

export function WhereToCard() {
  const { destinationChosen, profileName } = useAppExperience();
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
        const response = await fetch(WEATHER_URL);
        if (!response.ok) throw new Error("Weather request failed");
        const data = (await response.json()) as WeatherResponse;
        const current = data.current;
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
  }, []);

  if (destinationChosen) return null;

  const time = new Intl.DateTimeFormat("es-AR", {
    timeZone: ROSARIO_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const weatherLabel = weather
    ? describeWeather(weather.code, weather.isDay)
    : weatherUnavailable
      ? "Clima no disponible"
      : "Actualizando clima…";
  const alert = weather ? describeWeatherAlert(weather.code) : null;

  return (
    <View
      accessibilityLabel={`${greeting} Hora local ${time} en Rosario, Santa Fe. ${weather ? `${weather.temperature} grados, ${weatherLabel}.` : weatherLabel}`}
      style={styles.card}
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
            ROSARIO, SANTA FE
          </AppText>
          <AppText color="onPrimary" variant="title" style={styles.clock}>
            {time}
          </AppText>
          <AppText color="onPrimaryMuted" variant="caption">
            Hora local
          </AppText>
        </View>
        <View style={styles.separator} />
        <WeatherGlyph code={weather?.code} isDay={weather?.isDay ?? true} />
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
            alert.tone === "danger" ? styles.dangerAlert : styles.warningAlert,
          ]}
        >
          <AppIcon
            name="info"
            size={18}
            color={alert.tone === "danger" ? "#9A3026" : "#795000"}
          />
          <View style={styles.alertCopy}>
            <AppText
              variant="label"
              style={
                alert.tone === "danger" ? styles.dangerText : styles.warningText
              }
            >
              {alert.title}
            </AppText>
            <AppText
              variant="caption"
              style={
                alert.tone === "danger" ? styles.dangerText : styles.warningText
              }
            >
              {alert.message}
            </AppText>
          </View>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="link"
        onPress={() =>
          void Linking.openURL("https://open-meteo.com/").catch(() => {})
        }
        style={styles.attribution}
      >
        <AppText color="onPrimaryMuted" variant="caption">
          Clima de Rosario · Open-Meteo
        </AppText>
      </Pressable>
    </View>
  );
}

function WeatherGlyph({ code, isDay }: { code?: number; isDay: boolean }) {
  if (code === undefined || code === 0 || code === 1) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.weatherGlyph}
      >
        <View style={[styles.sun, !isDay && styles.moon]} />
        {isDay
          ? [0, 45, 90, 135].map((rotation) => (
              <View
                key={rotation}
                style={[
                  styles.sunRay,
                  { transform: [{ rotate: `${rotation}deg` }] },
                ]}
              />
            ))
          : null}
      </View>
    );
  }

  const isFog = code === 45 || code === 48;
  const isHail = code === 96 || code === 99;
  const isStorm = [95, 96, 97, 99].includes(code);
  const isSnow = [71, 73, 75, 77, 85, 86].includes(code);
  const hasRain = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(
    code,
  );

  if (isFog) {
    return (
      <View style={[styles.weatherGlyph, styles.fogGlyph]}>
        {[0, 1, 2].map((row) => (
          <View
            key={row}
            style={[styles.fogLine, row === 1 && styles.fogLineShort]}
          />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.weatherGlyph}>
      <View style={styles.cloudPuffLeft} />
      <View style={styles.cloudPuffRight} />
      <View style={styles.cloudBase} />
      {isStorm ? (
        <AppText color="accent" variant="title" style={styles.lightning}>
          ⚡
        </AppText>
      ) : isHail ? (
        <View style={styles.hailRow}>
          <View style={styles.hailStone} />
          <View style={styles.hailStone} />
          <View style={styles.hailStone} />
        </View>
      ) : isSnow ? (
        <View style={styles.snowRow}>
          <View style={styles.snowflake} />
          <View style={styles.snowflake} />
        </View>
      ) : hasRain ? (
        <View style={styles.rainRow}>
          <View style={styles.raindrop} />
          <View style={styles.raindrop} />
          <View style={styles.raindrop} />
        </View>
      ) : null}
    </View>
  );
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

function describeWeatherAlert(code: number): WeatherAlert | null {
  if (code === 96 || code === 99) {
    return {
      tone: "danger",
      title: "Posible granizo",
      message: "Condición meteorológica actual; no es una alerta oficial.",
    };
  }
  if ([66, 67].includes(code)) {
    return {
      tone: "danger",
      title: "Lluvia helada",
      message: "Puede reducir la adherencia. Conducí con precaución.",
    };
  }
  if ([65, 82, 95, 97].includes(code)) {
    return {
      tone: "warning",
      title: "Clima intenso",
      message:
        "Hay lluvia fuerte o tormenta. Revisá las condiciones del viaje.",
    };
  }
  return null;
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    overflow: "hidden",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryPressed,
  },
  greetingRow: {
    minHeight: 54,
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
    position: "relative",
    width: 42,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  sun: {
    width: 20,
    height: 20,
    borderWidth: 3,
    borderColor: "#FFD166",
    borderRadius: 10,
    backgroundColor: "#FFD166",
  },
  moon: {
    width: 22,
    height: 22,
    borderWidth: 0,
    borderRadius: 11,
    backgroundColor: "#EAF3FF",
  },
  sunRay: {
    position: "absolute",
    width: 3,
    height: 7,
    top: 1,
    borderRadius: 2,
    backgroundColor: "#FFD166",
  },
  cloudPuffLeft: {
    position: "absolute",
    left: 4,
    top: 14,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: "#F3F8F4",
  },
  cloudPuffRight: {
    position: "absolute",
    right: 4,
    top: 11,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#F3F8F4",
  },
  cloudBase: {
    position: "absolute",
    left: 4,
    right: 3,
    top: 24,
    height: 14,
    borderRadius: 8,
    backgroundColor: "#F3F8F4",
  },
  lightning: {
    position: "absolute",
    top: 26,
    left: 14,
    fontSize: 18,
    lineHeight: 22,
  },
  rainRow: {
    position: "absolute",
    top: 37,
    left: 8,
    right: 8,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  raindrop: {
    width: 3,
    height: 7,
    borderRadius: 2,
    backgroundColor: "#8ECDF0",
    transform: [{ rotate: "20deg" }],
  },
  hailRow: {
    position: "absolute",
    top: 38,
    left: 7,
    right: 7,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  hailStone: {
    width: 5,
    height: 5,
    borderRadius: radii.full,
    backgroundColor: "#EAF3FF",
  },
  snowRow: {
    position: "absolute",
    top: 37,
    left: 10,
    right: 10,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  snowflake: {
    width: 5,
    height: 5,
    borderRadius: radii.full,
    backgroundColor: "#D8ECFF",
  },
  fogGlyph: { gap: 5 },
  fogLine: {
    width: 34,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#E4EEE6",
  },
  fogLineShort: { width: 26, marginLeft: 4 },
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
  warningAlert: { borderColor: "#F3CD72", backgroundColor: "#FFF0C6" },
  dangerAlert: { borderColor: "#E3A19A", backgroundColor: "#FCE5E1" },
  alertCopy: { flex: 1, gap: 1 },
  warningText: { color: "#704500" },
  dangerText: { color: "#842B24" },
  attribution: { alignSelf: "flex-end", paddingVertical: 2 },
});
