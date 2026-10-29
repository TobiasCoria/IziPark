import { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { useAuth } from "../auth/AuthProvider";
import type { Vehicle } from "../auth/AuthProvider";
import type {
  AvailabilityResponse,
  CreateHoldRequest,
  DemoPaymentRequest,
  DemoPaymentResponse,
  HoldResponse,
  QuoteRequest,
  QuoteResponse,
  ReservationVehicleSelection,
} from "@izipark/contracts";
import {
  Action,
  AppText,
  PaymentCardPreview,
  Surface,
  TextField,
} from "../components";
import { ParkingRatingSummary } from "../home/ParkingRatingSummary";
import { colors, radii, spacing } from "../theme";
import {
  completeDemoStay,
  loadParkingRatingSummary,
  submitDemoStayReview,
} from "./parkingRatings";
import type { RootStackParamList } from "./types";

type DetailNavigation = NativeStackNavigationProp<
  RootStackParamList,
  "ParkingOptionDetail"
>;

type AvailabilityView = Pick<
  AvailabilityResponse,
  "availability" | "checkedAt"
>;

interface ApiError {
  error?: { message?: string };
}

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

export function DemoQuoteSection({
  optionId,
  optionTitle,
  navigation,
  onRatingUpdated,
}: {
  optionId: string;
  optionTitle: string;
  navigation: DetailNavigation;
  onRatingUpdated?: () => void;
}) {
  const { session, loadVehicles } = useAuth();
  const initialSchedule = getNextRosarioAccessTime();
  const [date, setDate] = useState(initialSchedule.date);
  const [time, setTime] = useState(initialSchedule.time);
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [vehicleMode, setVehicleMode] = useState<"saved" | "third_party">(
    "saved",
  );
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [thirdPartyModel, setThirdPartyModel] = useState("");
  const [thirdPartyPlate, setThirdPartyPlate] = useState("");
  const [loadingVehicles, setLoadingVehicles] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [availability, setAvailability] = useState<AvailabilityView | null>(
    null,
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<DemoPaymentMethod[]>([]);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState("");
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(false);
  const [creatingHold, setCreatingHold] = useState(false);
  const [hold, setHold] = useState<HoldResponse | null>(null);
  const [holdStatus, setHoldStatus] = useState<
    HoldResponse["status"] | "checking" | "unknown"
  >("held");
  const [holdSecondsRemaining, setHoldSecondsRemaining] = useState(180);
  const [holdIdempotencyKey, setHoldIdempotencyKey] = useState("");
  const [cancellingHold, setCancellingHold] = useState(false);
  const [payingDemo, setPayingDemo] = useState(false);
  const [demoPayment, setDemoPayment] = useState<DemoPaymentResponse | null>(
    null,
  );
  const [stayCompleted, setStayCompleted] = useState(false);
  const [completingStay, setCompletingStay] = useState(false);
  const [reviewStars, setReviewStars] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSummary, setReviewSummary] = useState<{
    average?: number;
    count: number;
  } | null>(null);
  const successScale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!session) {
      setVehicles([]);
      setSelectedVehicleId("");
      return;
    }

    let active = true;
    setLoadingVehicles(true);
    void loadVehicles()
      .then((loadedVehicles) => {
        if (!active) return;
        setVehicles(loadedVehicles);
        const preferredVehicle =
          loadedVehicles.find((vehicle) => vehicle.is_default) ??
          loadedVehicles[0];
        setSelectedVehicleId(preferredVehicle?.id ?? "");
      })
      .catch(() => {
        if (active)
          setError("No pudimos cargar tus autos. Volvé a intentarlo.");
      })
      .finally(() => {
        if (active) setLoadingVehicles(false);
      });

    return () => {
      active = false;
    };
  }, [loadVehicles, session]);

  const clearQuote = () => {
    setQuote(null);
    setAvailability(null);
    setReviewing(false);
    setHoldIdempotencyKey("");
    setMessage("");
    setError("");
  };

  const loadDemoPaymentMethods = async () => {
    if (!session?.user.id) {
      setPaymentMethods([]);
      setSelectedPaymentMethodId("");
      return;
    }
    setLoadingPaymentMethods(true);
    try {
      const stored = await AsyncStorage.getItem(
        `izipark:demo-payment-methods:${session.user.id}`,
      );
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      const methods = Array.isArray(parsed)
        ? parsed.filter(isDemoPaymentMethod)
        : [];
      setPaymentMethods(methods);
      setSelectedPaymentMethodId((current) =>
        methods.some((method) => method.id === current)
          ? current
          : (methods.find((method) => method.isDefault)?.id ??
            methods[0]?.id ??
            ""),
      );
    } catch {
      setError("No pudimos cargar las tarjetas de prueba de Mi cuenta.");
      setPaymentMethods([]);
    } finally {
      setLoadingPaymentMethods(false);
    }
  };

  const openReview = async () => {
    setError("");
    await loadDemoPaymentMethods();
    setReviewing(true);
  };

  const continueToDemoHold = async () => {
    setError("");
    if (!session || !quote) {
      setError("Volvé a calcular la cotización antes de continuar.");
      return;
    }
    if (!selectedPaymentMethodId) {
      setError("Elegí una tarjeta de prueba o agregala desde Mi cuenta.");
      return;
    }
    if (!apiUrl) {
      setError("La API local no está configurada para esta app.");
      return;
    }

    const idempotencyKey =
      holdIdempotencyKey ||
      `hold-${quote.quoteId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setHoldIdempotencyKey(idempotencyKey);
    const request: CreateHoldRequest = {
      quoteId: quote.quoteId,
      vehicle: quote.vehicle,
      acceptedQuoteVersion: quote.ruleVersion,
    };

    setCreatingHold(true);
    try {
      const response = await fetch(`${apiUrl}/v1/holds`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(request),
      });
      const body = (await response.json()) as HoldResponse | ApiError;
      if (!response.ok || !("holdId" in body)) {
        setError(
          (body as ApiError).error?.message ??
            "No pudimos crear el bloqueo de demostración.",
        );
        return;
      }
      setHold(body);
      setHoldStatus(body.status);
      setHoldSecondsRemaining(
        Math.max(
          0,
          Math.ceil((Date.parse(body.expiresAt) - Date.now()) / 1000),
        ),
      );
      setReviewing(false);
    } catch {
      setError("No pudimos conectar con la API para crear el bloqueo.");
    } finally {
      setCreatingHold(false);
    }
  };

  const cancelDemoHold = async () => {
    if (!hold || !session || !apiUrl) return;
    setCancellingHold(true);
    setError("");
    try {
      const response = await fetch(`${apiUrl}/v1/holds/${hold.holdId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const body = (await response.json()) as HoldResponse | ApiError;
      if (!response.ok || !("holdId" in body)) {
        setError(
          (body as ApiError).error?.message ??
            "No pudimos cancelar el bloqueo de demostración.",
        );
        return;
      }
      setHold(body);
      setHoldStatus(body.status);
    } catch {
      setError("No pudimos conectar con la API para cancelar el bloqueo.");
    } finally {
      setCancellingHold(false);
    }
  };

  const payWithDemoCard = async () => {
    if (!hold || !session || !apiUrl || !selectedPaymentMethod) return;
    setError("");
    setPayingDemo(true);
    try {
      const statusResponse = await fetch(`${apiUrl}/v1/holds/${hold.holdId}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const currentHold = (await statusResponse.json()) as
        HoldResponse | ApiError;
      if (
        !statusResponse.ok ||
        !("holdId" in currentHold) ||
        currentHold.status !== "held"
      ) {
        if ("holdId" in currentHold) {
          setHold(currentHold);
          setHoldStatus(currentHold.status);
        }
        setError(
          "El bloqueo venció o cambió. Volvé a cotizar antes de intentar el pago.",
        );
        return;
      }

      const request: DemoPaymentRequest = {
        paymentMethodId: selectedPaymentMethod.id,
      };
      const response = await fetch(
        `${apiUrl}/v1/holds/${hold.holdId}/demo-payment`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(request),
        },
      );
      const body = (await response.json()) as DemoPaymentResponse | ApiError;
      if (!response.ok || !("paymentId" in body)) {
        setError(
          (body as ApiError).error?.message ??
            "No pudimos completar el pago simulado. Volvé a intentarlo.",
        );
        return;
      }

      setDemoPayment(body);
      setHoldStatus("simulated_paid");
      successScale.setValue(0);
      playPaymentSuccessSound();
      Animated.spring(successScale, {
        toValue: 1,
        stiffness: 220,
        damping: 14,
        mass: 0.7,
        useNativeDriver: true,
      }).start();
    } catch {
      setError(
        "No pudimos conectar con la API para completar el pago simulado.",
      );
    } finally {
      setPayingDemo(false);
    }
  };

  const finishDemoStay = async () => {
    if (!demoPayment || !session) return;
    setCompletingStay(true);
    setReviewError("");
    try {
      await completeDemoStay(demoPayment.bookingId, session.access_token);
      setStayCompleted(true);
    } catch (caught) {
      setReviewError(
        caught instanceof Error
          ? caught.message
          : "No pudimos finalizar la estadía de demostración.",
      );
    } finally {
      setCompletingStay(false);
    }
  };

  const saveStayReview = async () => {
    if (!demoPayment || !session) return;
    if (!reviewStars) {
      setReviewError("Elegí una calificación de 1 a 5 estrellas.");
      return;
    }
    setReviewBusy(true);
    setReviewError("");
    try {
      await submitDemoStayReview(demoPayment.bookingId, session.access_token, {
        stars: reviewStars,
        comment: reviewComment.trim(),
      });
      setReviewSubmitted(true);
      const summary = await loadParkingRatingSummary(optionId);
      if (summary) {
        setReviewSummary({
          average: summary.average ?? undefined,
          count: summary.count,
        });
      }
      onRatingUpdated?.();
    } catch (caught) {
      setReviewError(
        caught instanceof Error
          ? caught.message
          : "No pudimos guardar tu opinión.",
      );
    } finally {
      setReviewBusy(false);
    }
  };

  const resetHoldFlow = () => {
    setHold(null);
    setDemoPayment(null);
    setHoldStatus("held");
    setHoldIdempotencyKey("");
    setReviewing(false);
    setQuote(null);
    setAvailability(null);
    setMessage("");
    setError("");
    setStayCompleted(false);
    setCompletingStay(false);
    setReviewStars(0);
    setReviewComment("");
    setReviewSubmitted(false);
    setReviewBusy(false);
    setReviewError("");
    setReviewSummary(null);
  };

  const showMercadoPagoComingSoon = () => {
    Alert.alert(
      "Mercado Pago · Próximamente",
      "Todavía no se puede iniciar un pago. Este bloqueo es una demostración y no confirma una reserva.",
      [{ text: "Entendido" }],
    );
  };

  useEffect(() => {
    if (!hold || demoPayment || !session || !apiUrl) return;
    let active = true;
    let statusRequested = false;

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((Date.parse(hold.expiresAt) - Date.now()) / 1000),
      );
      setHoldSecondsRemaining(remaining);
      if (remaining === 0 && !statusRequested && hold.status === "held") {
        statusRequested = true;
        setHoldStatus("checking");
        void fetch(`${apiUrl}/v1/holds/${hold.holdId}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
          .then(async (response) => {
            const body = (await response.json()) as HoldResponse | ApiError;
            if (!response.ok || !("holdId" in body)) {
              throw new Error("No pudimos verificar el bloqueo.");
            }
            if (active) {
              setHold(body);
              setHoldStatus(body.status);
            }
          })
          .catch(() => {
            if (active) setHoldStatus("unknown");
          });
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [demoPayment, hold, session]);

  const buildVehicle = (): ReservationVehicleSelection | undefined => {
    if (vehicleMode === "saved") {
      return selectedVehicleId
        ? { kind: "saved", vehicleId: selectedVehicleId }
        : undefined;
    }

    return {
      kind: "third_party",
      model: thirdPartyModel.trim(),
      plate: thirdPartyPlate.trim(),
    };
  };

  const requestQuote = async () => {
    clearQuote();

    if (!session) {
      navigation.navigate("PhoneAuth", { mode: "sign-in" });
      return;
    }

    if (!apiUrl) {
      setError("La API local no está configurada para esta app.");
      return;
    }

    const vehicle = buildVehicle();
    if (!vehicle) {
      setError("Agregá un auto en Mi cuenta o elegí uno de tercero.");
      return;
    }

    const minutes = Number(durationMinutes);
    if (!Number.isInteger(minutes) || minutes < 30 || minutes > 10_080) {
      setError("La duración debe ser de 30 minutos a 7 días.");
      return;
    }

    if (!isValidRosarioInput(date, time)) {
      setError("Revisá la fecha y la hora de entrada.");
      return;
    }

    const startsAtDate = new Date(`${date}T${time}:00-03:00`);
    if (!Number.isFinite(startsAtDate.getTime())) {
      setError("La fecha o la hora no son válidas.");
      return;
    }

    const endsAtDate = new Date(startsAtDate.getTime() + minutes * 60_000);
    const request: QuoteRequest = {
      spaceId: optionId,
      startsAt: startsAtDate.toISOString(),
      endsAt: endsAtDate.toISOString(),
      vehicle,
    };
    const query = new URLSearchParams({
      startsAt: request.startsAt,
      endsAt: request.endsAt,
    });

    setQuoting(true);
    try {
      const [availabilityResponse, quoteResponse] = await Promise.all([
        fetch(
          `${apiUrl}/v1/parking-spaces/${encodeURIComponent(optionId)}/availability?${query.toString()}`,
          {
            headers: { Authorization: `Bearer ${session.access_token}` },
          },
        ),
        fetch(`${apiUrl}/v1/quotes`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(request),
        }),
      ]);

      const availabilityBody = (await availabilityResponse.json()) as
        AvailabilityResponse | ApiError;
      if (availabilityResponse.ok && "availability" in availabilityBody) {
        setAvailability(availabilityBody);
      }

      const quoteBody = (await quoteResponse.json()) as
        QuoteResponse | ApiError;
      if (!quoteResponse.ok || !("quoteId" in quoteBody)) {
        setError(
          (quoteBody as ApiError).error?.message ??
            "No pudimos calcular la cotización. Volvé a intentarlo.",
        );
        return;
      }

      setQuote(quoteBody);
      setMessage(
        "Cotización de prueba: revisá el resumen. Continuar solo abre un bloqueo local de demostración; no inicia un pago.",
      );
    } catch {
      setError(
        "No pudimos conectar con la API local. Revisá que esté iniciada.",
      );
    } finally {
      setQuoting(false);
    }
  };

  const displayedVehicle = !quote
    ? ""
    : quote.vehicle.kind === "third_party"
      ? `${quote.vehicle.model} · ${quote.vehicle.plate}`
      : (() => {
          const vehicle = vehicles.find(
            (item) =>
              item.id ===
              (quote.vehicle.kind === "saved" ? quote.vehicle.vehicleId : ""),
          );
          return vehicle
            ? `${vehicle.make} ${vehicle.model} · ${vehicle.plate}`
            : "Auto guardado en tu cuenta";
        })();
  const selectedPaymentMethod = paymentMethods.find(
    (method) => method.id === selectedPaymentMethodId,
  );

  return (
    <Surface elevated style={styles.card}>
      <View style={styles.heading}>
        <AppText color="primary" variant="caption" style={styles.eyebrow}>
          COTIZACIÓN DE PRUEBA
        </AppText>
        <AppText variant="title">Prepará tu estadía</AppText>
        <AppText color="muted">
          El estacionamiento permite entrar y salir de 06:00 a 22:00. El auto
          puede permanecer durante la noche.
        </AppText>
      </View>

      {!reviewing && !hold ? (
        <>
          <View style={styles.fieldRow}>
            <View style={styles.halfField}>
              <TextField
                label="Fecha de entrada"
                value={date}
                onChangeText={(value) => {
                  setDate(value);
                  clearQuote();
                }}
                placeholder="AAAA-MM-DD"
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />
            </View>
            <View style={styles.halfField}>
              <TextField
                label="Hora de entrada"
                value={time}
                onChangeText={(value) => {
                  setTime(value);
                  clearQuote();
                }}
                placeholder="HH:MM"
                keyboardType="numbers-and-punctuation"
                maxLength={5}
              />
            </View>
          </View>

          <TextField
            label="Duración en minutos"
            value={durationMinutes}
            onChangeText={(value) => {
              setDurationMinutes(value.replace(/\D/g, ""));
              clearQuote();
            }}
            placeholder="30 a 10080"
            keyboardType="number-pad"
            hint="Mínimo 30 minutos; máximo 7 días."
          />

          <View style={styles.modeGroup}>
            <AppText variant="label">¿Con qué auto vas?</AppText>
            <View style={styles.modeRow}>
              <ModeButton
                label="Tus autos"
                selected={vehicleMode === "saved"}
                onPress={() => {
                  setVehicleMode("saved");
                  clearQuote();
                }}
              />
              <ModeButton
                label="Auto de un tercero"
                selected={vehicleMode === "third_party"}
                onPress={() => {
                  setVehicleMode("third_party");
                  clearQuote();
                }}
              />
            </View>
          </View>

          {vehicleMode === "saved" ? (
            <View style={styles.vehicleList}>
              {loadingVehicles ? (
                <AppText color="muted">Cargando tus autos…</AppText>
              ) : vehicles.length ? (
                vehicles.map((vehicle) => (
                  <ModeButton
                    key={vehicle.id}
                    label={`${vehicle.make} ${vehicle.model} · ${vehicle.plate}${vehicle.is_default ? " · Habitual" : ""}`}
                    selected={selectedVehicleId === vehicle.id}
                    onPress={() => {
                      setSelectedVehicleId(vehicle.id);
                      clearQuote();
                    }}
                  />
                ))
              ) : (
                <View style={styles.emptyVehicles}>
                  <AppText color="muted">
                    Todavía no agregaste autos a tu cuenta.
                  </AppText>
                  <Action
                    label="Agregar un auto en Mi cuenta"
                    variant="secondary"
                    onPress={() => navigation.navigate("AccountHome")}
                  />
                </View>
              )}
            </View>
          ) : (
            <View style={styles.vehicleFields}>
              <TextField
                label="Modelo"
                value={thirdPartyModel}
                onChangeText={(value) => {
                  setThirdPartyModel(value);
                  clearQuote();
                }}
                placeholder="Ej.: Toyota Etios"
                maxLength={80}
              />
              <TextField
                label="Patente"
                value={thirdPartyPlate}
                onChangeText={(value) => {
                  setThirdPartyPlate(value.toUpperCase());
                  clearQuote();
                }}
                placeholder="Ej.: AB123CD"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
              />
            </View>
          )}

          {!session ? (
            <View style={styles.signInNotice}>
              <AppText color="muted">
                Iniciá sesión para solicitar una cotización asociada a tu
                cuenta.
              </AppText>
              <Action
                label="Iniciar sesión"
                onPress={() =>
                  navigation.navigate("PhoneAuth", { mode: "sign-in" })
                }
              />
            </View>
          ) : (
            <Action
              label={quoting ? "Calculando…" : "Calcular cotización simulada"}
              onPress={() => void requestQuote()}
              disabled={quoting || loadingVehicles}
            />
          )}
        </>
      ) : null}

      {error ? (
        <View style={styles.errorNotice} accessibilityLiveRegion="polite">
          <AppText color="primary">{error}</AppText>
        </View>
      ) : null}

      {quote && !reviewing && !hold ? (
        <View style={styles.quoteResult} accessibilityRole="summary">
          <View style={styles.quoteTitle}>
            <AppText variant="bodyStrong">Estimación</AppText>
            <AppText variant="title">
              {formatArs(
                quote.components.find((part) => part.kind === "charge")
                  ?.amountMinor ?? 0,
              )}
            </AppText>
          </View>
          {quote.components.map((component) => (
            <AppText key={component.code} color="muted">
              {component.label}
            </AppText>
          ))}
          <AppText color="primary" variant="label">
            {quote.displayNotice}
          </AppText>
          <Action
            label="Revisar resumen"
            variant="secondary"
            onPress={() => void openReview()}
            disabled={loadingPaymentMethods}
          />
        </View>
      ) : null}

      {reviewing && quote ? (
        <View style={styles.reviewPanel} accessibilityRole="summary">
          <AppText variant="title">Revisá tu estadía</AppText>
          <AppText variant="bodyStrong">{optionTitle}</AppText>
          <AppText color="muted">
            Entrada: {formatRosarioDateTime(quote.startsAt)}
          </AppText>
          <AppText color="muted">
            Salida: {formatRosarioDateTime(quote.endsAt)}
          </AppText>
          <AppText color="muted">Vehículo: {displayedVehicle}</AppText>
          <View style={styles.totalRow}>
            <AppText variant="bodyStrong">Total simulado</AppText>
            <AppText variant="title">
              {formatArs(
                quote.components.find((part) => part.kind === "charge")
                  ?.amountMinor ?? 0,
              )}
            </AppText>
          </View>
          {quote.components.map((component) => (
            <AppText key={component.code} color="muted">
              {component.label}
            </AppText>
          ))}
          <AppText variant="bodyStrong">Tarjeta de prueba</AppText>
          {loadingPaymentMethods ? (
            <AppText color="muted">Cargando tarjetas…</AppText>
          ) : paymentMethods.length ? (
            <View style={styles.paymentMethodList}>
              {paymentMethods.map((method) => (
                <ModeButton
                  key={method.id}
                  label={`${method.alias} · ${method.brand} •••• ${method.lastFour}${method.isDefault ? " · Preferida" : ""}`}
                  selected={selectedPaymentMethodId === method.id}
                  onPress={() => setSelectedPaymentMethodId(method.id)}
                />
              ))}
              {selectedPaymentMethod ? (
                <PaymentCardPreview
                  alias={selectedPaymentMethod.alias}
                  brand={selectedPaymentMethod.brand}
                  cardholder={selectedPaymentMethod.cardholder}
                  number=""
                  lastFour={selectedPaymentMethod.lastFour}
                  expiration={`${String(selectedPaymentMethod.expirationMonth).padStart(2, "0")}/${String(selectedPaymentMethod.expirationYear).slice(-2)}`}
                />
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyVehicles}>
              <AppText color="muted">
                Todavía no agregaste una tarjeta de prueba. Mercado Pago no está
                conectado.
              </AppText>
              <Action
                label="Agregar tarjeta en Mi cuenta"
                variant="secondary"
                onPress={() => navigation.navigate("AccountHome")}
              />
            </View>
          )}
          <View style={styles.warningNotice}>
            <AppText variant="label">
              La disponibilidad no está verificada. Este bloqueo es una
              demostración: no crea una reserva ni realiza un cobro.
            </AppText>
          </View>
          <Action
            label={creatingHold ? "Abriendo bloqueo…" : "Continuar al pago"}
            onPress={() => void continueToDemoHold()}
            disabled={
              creatingHold || loadingPaymentMethods || !selectedPaymentMethodId
            }
          />
          <Action
            label="Mercado Pago · Próximamente"
            variant="secondary"
            onPress={showMercadoPagoComingSoon}
          />
          <Action
            label="Volver a editar"
            variant="secondary"
            onPress={() => setReviewing(false)}
          />
        </View>
      ) : null}

      {hold && demoPayment ? (
        <View style={styles.reviewPanel} accessibilityRole="summary">
          <View style={styles.successHeader}>
            <Animated.View
              style={[
                styles.successMark,
                {
                  opacity: successScale,
                  transform: [{ scale: successScale }],
                },
              ]}
              accessibilityLabel="Pago simulado aprobado"
            >
              <AppText color="onPrimary" variant="title">
                ✓
              </AppText>
            </Animated.View>
            <AppText variant="title">Pago simulado aprobado</AppText>
          </View>
          <AppText variant="bodyStrong">Comprobante de demostración</AppText>
          {selectedPaymentMethod ? (
            <PaymentCardPreview
              alias={selectedPaymentMethod.alias}
              brand={selectedPaymentMethod.brand}
              cardholder={selectedPaymentMethod.cardholder}
              number=""
              lastFour={selectedPaymentMethod.lastFour}
              expiration={`${String(selectedPaymentMethod.expirationMonth).padStart(2, "0")}/${String(selectedPaymentMethod.expirationYear).slice(-2)}`}
            />
          ) : null}
          <View style={styles.receiptRows}>
            <ReceiptRow label="Estacionamiento" value={optionTitle} />
            <ReceiptRow
              label="Entrada"
              value={formatRosarioDateTime(demoPayment.quote.startsAt)}
            />
            <ReceiptRow
              label="Salida"
              value={formatRosarioDateTime(demoPayment.quote.endsAt)}
            />
            <ReceiptRow label="Vehículo" value={displayedVehicle} />
            <ReceiptRow
              label="Medio de pago"
              value={
                selectedPaymentMethod
                  ? `${selectedPaymentMethod.alias} · ${selectedPaymentMethod.brand} •••• ${selectedPaymentMethod.lastFour}`
                  : "Tarjeta de prueba"
              }
            />
            <ReceiptRow
              label="Referencia"
              value={demoPayment.paymentId.slice(0, 8).toUpperCase()}
            />
            <ReceiptRow
              label="Reserva de prueba"
              value={demoPayment.bookingId.slice(0, 8).toUpperCase()}
            />
          </View>
          <View style={styles.totalRow}>
            <AppText variant="bodyStrong">Total simulado</AppText>
            <AppText variant="title">
              {formatArs(demoPayment.amountMinor)}
            </AppText>
          </View>
          <View style={styles.warningNotice}>
            <AppText variant="label">
              No se realizó ningún cobro ni reserva real. Para probar la
              opinión, finalizá primero esta estadía de demostración.
            </AppText>
          </View>
          {!stayCompleted ? (
            <Action
              disabled={completingStay}
              label={
                completingStay
                  ? "Finalizando…"
                  : "Simular salida y finalizar estadía"
              }
              onPress={() => void finishDemoStay()}
            />
          ) : reviewSubmitted ? (
            <View style={styles.reviewPrompt}>
              <AppText variant="title">¡Gracias por tu opinión!</AppText>
              <AppText color="muted" variant="caption">
                Tu valoración cuenta para el promedio de este estacionamiento.
              </AppText>
              {reviewSummary ? (
                <ParkingRatingSummary
                  average={reviewSummary.average}
                  count={reviewSummary.count}
                />
              ) : null}
            </View>
          ) : (
            <View style={styles.reviewPrompt}>
              <AppText variant="title">¿Cómo estuvo tu estadía?</AppText>
              <AppText color="muted" variant="caption">
                Solo se aceptan opiniones después de finalizar una estadía.
              </AppText>
              <View style={styles.ratingStars}>
                {[1, 2, 3, 4, 5].map((stars) => (
                  <Pressable
                    key={stars}
                    accessibilityRole="radio"
                    accessibilityLabel={`${stars} ${stars === 1 ? "estrella" : "estrellas"}`}
                    accessibilityState={{ selected: reviewStars === stars }}
                    onPress={() => setReviewStars(stars)}
                    style={[
                      styles.ratingStarButton,
                      reviewStars === stars && styles.ratingStarSelected,
                    ]}
                  >
                    <AppText
                      color={reviewStars >= stars ? "accent" : "muted"}
                      variant="title"
                      style={styles.ratingStarGlyph}
                    >
                      {reviewStars >= stars ? "★" : "☆"}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <TextField
                label="Comentario (opcional)"
                value={reviewComment}
                onChangeText={setReviewComment}
                placeholder="¿Qué le recomendarías a otra persona?"
                multiline
                numberOfLines={3}
                maxLength={500}
                textAlignVertical="top"
              />
              <AppText color="muted" variant="caption">
                {reviewComment.length}/500 · Se mostrará como opinión de una
                estadía verificada.
              </AppText>
              {reviewError ? (
                <AppText accessibilityRole="alert" color="primary">
                  {reviewError}
                </AppText>
              ) : null}
              <Action
                disabled={reviewBusy}
                label={reviewBusy ? "Guardando opinión…" : "Enviar valoración"}
                onPress={() => void saveStayReview()}
              />
            </View>
          )}
          {!stayCompleted || reviewSubmitted ? (
            <Action label="Listo" variant="secondary" onPress={resetHoldFlow} />
          ) : null}
        </View>
      ) : null}

      {hold && !demoPayment ? (
        <View style={styles.reviewPanel} accessibilityRole="summary">
          <AppText variant="title">
            {holdStatus === "held" || holdStatus === "checking"
              ? "Bloqueo de demostración"
              : holdStatus === "expired"
                ? "El bloqueo venció"
                : holdStatus === "cancelled"
                  ? "Bloqueo cancelado"
                  : "No pudimos verificar el bloqueo"}
          </AppText>
          <AppText variant="bodyStrong">{optionTitle}</AppText>
          <AppText color="muted">
            {formatRosarioDateTime(hold.quote.startsAt)} ·{" "}
            {formatRosarioDateTime(hold.quote.endsAt)}
          </AppText>
          <AppText color="muted">Vehículo: {displayedVehicle}</AppText>
          {holdStatus === "held" || holdStatus === "checking" ? (
            <AppText variant="title">
              {Math.floor(holdSecondsRemaining / 60)}:
              {String(holdSecondsRemaining % 60).padStart(2, "0")}
            </AppText>
          ) : null}
          <View style={styles.warningNotice}>
            <AppText variant="label">
              Disponibilidad sin verificar. El pago y la confirmación serán
              simulados: no habrá cobro ni reserva real.
            </AppText>
          </View>
          {holdStatus === "held" ? (
            <Action
              label={
                payingDemo ? "Procesando pago…" : "Pagar con tarjeta de prueba"
              }
              onPress={() => void payWithDemoCard()}
              disabled={
                payingDemo ||
                holdSecondsRemaining <= 0 ||
                !selectedPaymentMethodId
              }
              icon={
                payingDemo ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : undefined
              }
            />
          ) : null}
          <Action
            label="Mercado Pago · Próximamente"
            variant="secondary"
            onPress={showMercadoPagoComingSoon}
          />
          {holdStatus === "held" || holdStatus === "checking" ? (
            <Action
              label={
                cancellingHold ? "Cancelando…" : "Cancelar bloqueo de prueba"
              }
              variant="secondary"
              onPress={() => void cancelDemoHold()}
              disabled={cancellingHold || holdStatus === "checking"}
            />
          ) : (
            <Action label="Volver a cotizar" onPress={resetHoldFlow} />
          )}
          {holdStatus === "unknown" ? (
            <Action
              label="Volver a verificar"
              variant="secondary"
              onPress={() => {
                setHoldStatus("checking");
                void fetch(`${apiUrl}/v1/holds/${hold.holdId}`, {
                  headers: { Authorization: `Bearer ${session?.access_token}` },
                })
                  .then(async (response) => {
                    const body = (await response.json()) as
                      HoldResponse | ApiError;
                    if (!response.ok || !("holdId" in body)) throw new Error();
                    setHold(body);
                    setHoldStatus(body.status);
                  })
                  .catch(() => setHoldStatus("unknown"));
              }}
            />
          ) : null}
        </View>
      ) : null}

      {availability?.availability === "unverified" && !hold && !reviewing ? (
        <View style={styles.availabilityNotice}>
          <AppText color="muted">
            Disponibilidad sin verificar. La cotización no confirma que haya un
            lugar libre y todavía no se puede reservar.
          </AppText>
        </View>
      ) : null}
      {message ? <AppText color="muted">{message}</AppText> : null}
    </Surface>
  );
}

function ModeButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.modeButton, selected && styles.modeButtonSelected]}
    >
      <AppText color={selected ? "onPrimary" : "primary"} variant="label">
        {label}
      </AppText>
    </Pressable>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.receiptRow}>
      <AppText color="muted">{label}</AppText>
      <AppText variant="label" style={styles.receiptValue}>
        {value}
      </AppText>
    </View>
  );
}

function getNextRosarioAccessTime(): { date: string; time: string } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  const date = `${value("year")}-${value("month")}-${value("day")}`;
  const currentMinutes = Number(value("hour")) * 60 + Number(value("minute"));
  const roundedMinutes = Math.ceil((currentMinutes + 1) / 30) * 30;

  if (roundedMinutes >= 22 * 60) {
    const tomorrow = new Date(`${date}T12:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return { date: tomorrow.toISOString().slice(0, 10), time: "06:00" };
  }

  if (roundedMinutes < 6 * 60) {
    return { date, time: "06:00" };
  }

  const hour = String(Math.floor(roundedMinutes / 60)).padStart(2, "0");
  const minute = String(roundedMinutes % 60).padStart(2, "0");
  return { date, time: `${hour}:${minute}` };
}

function formatArs(amountMinor: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(amountMinor / 100);
}

function formatRosarioDateTime(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function playPaymentSuccessSound() {
  try {
    // Do not import expo-audio when this installed dev client predates its
    // native module; requiring it directly would throw from the module loader.
    if (!requireOptionalNativeModule("ExpoAudio")) return;
    const { createAudioPlayer } = require("expo-audio");
    const player = createAudioPlayer(
      require("../../assets/payment-success.wav"),
    );
    player.play();
    setTimeout(() => player.release(), 1200);
  } catch {
    // Older native binaries do not have ExpoAudio registered yet.
  }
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

function isValidRosarioInput(date: string, time: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    return false;
  }

  const [year = Number.NaN, month = Number.NaN, day = Number.NaN] = date
    .split("-")
    .map(Number);
  const [hour = Number.NaN, minute = Number.NaN] = time.split(":").map(Number);
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return (
    year >= 2000 &&
    year <= 2100 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= maxDay &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.resultCard,
    borderColor: colors.resultCardBorder,
  },
  heading: { gap: spacing.sm },
  eyebrow: { letterSpacing: 1, fontWeight: "700" },
  fieldRow: { flexDirection: "row", gap: spacing.md },
  halfField: { flex: 1 },
  modeGroup: { gap: spacing.sm },
  modeRow: { flexDirection: "row", gap: spacing.sm },
  modeButton: {
    flexGrow: 1,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  modeButtonSelected: { backgroundColor: colors.primary },
  vehicleList: { gap: spacing.sm },
  vehicleFields: { gap: spacing.md },
  emptyVehicles: { gap: spacing.md },
  signInNotice: { gap: spacing.md },
  errorNotice: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    backgroundColor: colors.accentMuted,
  },
  quoteResult: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  reviewPanel: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  reviewPrompt: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  ratingStars: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  ratingStarButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  ratingStarSelected: { backgroundColor: colors.accentMuted },
  ratingStarGlyph: { fontSize: 28, lineHeight: 34 },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.resultCardBorder,
  },
  paymentMethodList: { gap: spacing.sm },
  warningNotice: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.md,
    backgroundColor: colors.accentMuted,
  },
  successHeader: { alignItems: "center", gap: spacing.md },
  successMark: {
    width: 72,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  receiptRows: { gap: spacing.md },
  receiptRow: { gap: spacing.xs },
  receiptValue: { color: colors.text },
  quoteTitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  availabilityNotice: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.md,
    backgroundColor: colors.infoSurface,
  },
});
