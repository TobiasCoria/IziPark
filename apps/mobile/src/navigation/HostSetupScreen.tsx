import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Alert, StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
  Surface,
  StatePanel,
  StatusBadge,
  TextField,
} from "../components";
import { destinations } from "../home/fixtures";
import {
  autocompleteMapsPlace,
  createMapsSessionToken,
  resolveMapsPlace,
} from "../home/mapsSearch";
import type { MapsCoordinate, MapsPlaceSuggestion } from "@izipark/contracts";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import { activateDemoHostAccount } from "./demoHostAccess";
import type { DemoHostSpot } from "./demoHostSpots";
import {
  createHostParkingSpace,
  loadDemoHostSpots,
  saveDemoHostSpots,
  updateHostParkingSpace,
  updateHostParkingSpaceStatus,
  reportHostParkingAvailability,
} from "./demoHostSpots";
import type { RootStackScreenProps } from "./types";

type SpotDraft = Omit<
  DemoHostSpot,
  | "id"
  | "ownerId"
  | "identityCheck"
  | "status"
  | "source"
  | "updatedAt"
  | "listingMode"
  | "reviewNote"
  | "destinationDistanceMeters"
  | "location"
  | "maxVehicleLengthCm"
  | "maxVehicleWidthCm"
  | "maxVehicleHeightCm"
  | "dimensionsSource"
> & {
  destinationDistanceMeters: string;
  maxVehicleLengthCm: string;
  maxVehicleWidthCm: string;
  maxVehicleHeightCm: string;
  demoPhotos: { entry: boolean; parkingArea: boolean };
  verifiedLocation: MapsCoordinate | null;
};
const emptyDraft: SpotDraft = {
  ownerName: "",
  ownerLastName: "",
  contactEmail: "",
  garageName: "",
  address: "",
  locality: "Rosario",
  referenceDestinationId: destinations[0]?.id ?? "monumento-bandera",
  demoPhotos: { entry: false, parkingArea: false },
  garageType: "private",
  covered: "covered",
  capacity: "",
  schedule: "",
  hourlyRate: "",
  weeklyRate: "",
  accessRules: "",
  restrictions: "",
  description: "",
  destinationDistanceMeters: "300",
  maxVehicleLengthCm: "",
  maxVehicleWidthCm: "",
  maxVehicleHeightCm: "",
  verifiedLocation: null,
};

export function HostSetupScreen({
  navigation,
}: RootStackScreenProps<"HostSetup">) {
  const { session } = useAuth();
  const {
    darkMode,
    setHostAccountActive,
    setActiveExperience,
    deviceLocation,
  } = useAppExperience();
  const [draft, setDraft] = useState<SpotDraft>(emptyDraft);
  const [dni, setDni] = useState("");
  const [spots, setSpots] = useState<DemoHostSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formStep, setFormStep] = useState(0);
  const [addressSuggestions, setAddressSuggestions] = useState<
    MapsPlaceSuggestion[]
  >([]);
  const [addressLookupError, setAddressLookupError] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const addressSessionToken = useRef("");
  const addressSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ownerId = session?.user.id;

  useFocusEffect(
    useCallback(() => {
      if (!ownerId) {
        setLoading(false);
        return;
      }
      let active = true;
      setLoading(true);
      void loadDemoHostSpots()
        .then((all) => {
          if (active)
            setSpots(
              all.filter(
                (spot) => spot.ownerId === ownerId && spot.source === "host",
              ),
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [ownerId]),
  );

  const update = <K extends keyof SpotDraft>(field: K, value: SpotDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
  };
  const startNew = () => {
    setDraft(emptyDraft);
    setAddressSuggestions([]);
    setAddressLookupError("");
    setDni("");
    setEditingId(null);
    setError("");
    setFormStep(0);
    setShowForm(true);
  };
  const startEdit = (spot: DemoHostSpot) => {
    const firstName = session?.user.user_metadata?.first_name;
    const lastName = session?.user.user_metadata?.last_name;
    setDraft({
      ...spot,
      ownerName:
        spot.ownerName || (typeof firstName === "string" ? firstName : ""),
      ownerLastName:
        spot.ownerLastName || (typeof lastName === "string" ? lastName : ""),
      contactEmail: spot.contactEmail || session?.user.email || "",
      destinationDistanceMeters: String(spot.destinationDistanceMeters),
      maxVehicleLengthCm: spot.maxVehicleLengthCm
        ? String(spot.maxVehicleLengthCm)
        : "",
      maxVehicleWidthCm: spot.maxVehicleWidthCm
        ? String(spot.maxVehicleWidthCm)
        : "",
      maxVehicleHeightCm: spot.maxVehicleHeightCm
        ? String(spot.maxVehicleHeightCm)
        : "",
      verifiedLocation: spot.location ?? null,
      demoPhotos: {
        entry: spot.demoPhotos?.entry ?? false,
        parkingArea: spot.demoPhotos?.parkingArea ?? false,
      },
    });
    setDni("");
    setEditingId(spot.id);
    setError("");
    setFormStep(0);
    setShowForm(true);
  };

  const continueForm = () => {
    setError("");
    const previousSpot = editingId
      ? spots.find((spot) => spot.id === editingId)
      : undefined;
    const requiresIdentity = previousSpot?.storage !== "supabase";

    if (formStep === 0 && requiresIdentity) {
      if (!draft.ownerName.trim() || !draft.ownerLastName.trim())
        return setError("Completá tu nombre y apellido para seguir.");
      if (!/^\d{7,8}$/.test(dni.replace(/\D/g, "")))
        return setError("Ingresá el DNI de prueba de 7 u 8 dígitos.");
      if (!/^\S+@\S+\.\S+$/.test(draft.contactEmail.trim()))
        return setError("Ingresá un email de contacto válido.");
    }
    if (formStep === 1) {
      if (
        !draft.garageName.trim() ||
        !draft.address.trim() ||
        !draft.locality.trim()
      )
        return setError("Completá el nombre, la dirección y la localidad.");
      if (!draft.verifiedLocation)
        return setError(
          "Elegí una coincidencia de Google Maps para fijar la dirección.",
        );
      if (
        !/^\d+$/.test(draft.destinationDistanceMeters) ||
        Number(draft.destinationDistanceMeters) < 50 ||
        Number(draft.destinationDistanceMeters) > 10_000
      )
        return setError(
          "Indicá una distancia de referencia entre 50 y 10.000 metros.",
        );
    }
    if (formStep === 2) {
      const dimensions = [
        draft.maxVehicleLengthCm,
        draft.maxVehicleWidthCm,
        draft.maxVehicleHeightCm,
      ];
      if (!/^\d+$/.test(draft.capacity) || Number(draft.capacity) < 1)
        return setError("Indicá cuántos vehículos entran.");
      if (
        dimensions.some(
          (value) =>
            value !== "" &&
            (!/^\d+$/.test(value) ||
              Number(value) < 100 ||
              Number(value) > 1000),
        )
      )
        return setError(
          "Las dimensiones deben estar entre 100 y 1.000 cm, o quedar vacías si no están medidas.",
        );
      if (
        !draft.schedule.trim() ||
        !/^\d+$/.test(draft.hourlyRate) ||
        !/^\d+$/.test(draft.weeklyRate) ||
        !draft.accessRules.trim() ||
        !draft.restrictions.trim() ||
        !draft.description.trim()
      )
        return setError(
          "Completá horarios, tarifas, acceso, restricciones y descripción.",
        );
      if (
        requiresIdentity &&
        (!draft.demoPhotos.entry || !draft.demoPhotos.parkingArea)
      )
        return setError(
          "Marcá las dos fotos de prueba requeridas para revisión.",
        );
    }
    setFormStep((current) => Math.min(3, current + 1));
  };

  const submit = async () => {
    setError("");
    if (!ownerId) return;
    const previousSpot = editingId
      ? spots.find((spot) => spot.id === editingId)
      : undefined;
    const isPersistedSpot = previousSpot?.storage === "supabase";
    if (!isPersistedSpot) {
      if (!draft.ownerName.trim() || !draft.ownerLastName.trim())
        return setError("Completá tu nombre y apellido.");
      if (!/^\d{7,8}$/.test(dni.replace(/\D/g, "")))
        return setError("Ingresá un DNI de prueba de 7 u 8 dígitos.");
      if (!/^\S+@\S+\.\S+$/.test(draft.contactEmail.trim()))
        return setError("Ingresá un email de contacto válido.");
    }
    if (
      !draft.garageName.trim() ||
      !draft.address.trim() ||
      !draft.locality.trim()
    )
      return setError("Completá el nombre del garage y la dirección.");
    if (!draft.verifiedLocation)
      return setError(
        "Elegí la dirección que Google Maps encontró para poder ubicar la cochera con precisión.",
      );
    const dimensionFields = [
      draft.maxVehicleLengthCm,
      draft.maxVehicleWidthCm,
      draft.maxVehicleHeightCm,
    ];
    if (
      dimensionFields.some(
        (value) =>
          value !== "" &&
          (!/^\d+$/.test(value) || Number(value) < 100 || Number(value) > 1000),
      )
    )
      return setError(
        "Las dimensiones deben estar entre 100 y 1.000 cm, o quedar vacías si no están medidas.",
      );
    if (!/^\d+$/.test(draft.capacity) || Number(draft.capacity) < 1)
      return setError("Indicá cuántos vehículos entran.");
    if (
      !/^\d+$/.test(draft.destinationDistanceMeters) ||
      Number(draft.destinationDistanceMeters) < 50 ||
      Number(draft.destinationDistanceMeters) > 10000
    )
      return setError(
        "Indicá una distancia aproximada entre 50 y 10.000 metros.",
      );
    if (
      !draft.schedule.trim() ||
      !/^\d+$/.test(draft.hourlyRate) ||
      !/^\d+$/.test(draft.weeklyRate) ||
      !draft.accessRules.trim() ||
      !draft.restrictions.trim() ||
      !draft.description.trim()
    )
      return setError(
        "Completá horarios, tarifas, acceso, restricciones y descripción.",
      );
    if (
      !isPersistedSpot &&
      (!draft.demoPhotos.entry || !draft.demoPhotos.parkingArea)
    )
      return setError(
        "Adjuntá las dos fotos de prueba requeridas para revisión.",
      );
    setBusy(true);
    try {
      const all = await loadDemoHostSpots();
      const previous = editingId
        ? all.find((spot) => spot.id === editingId)
        : undefined;
      const saved: DemoHostSpot = {
        ...draft,
        destinationDistanceMeters: Number(draft.destinationDistanceMeters),
        maxVehicleLengthCm: draft.maxVehicleLengthCm
          ? Number(draft.maxVehicleLengthCm)
          : null,
        maxVehicleWidthCm: draft.maxVehicleWidthCm
          ? Number(draft.maxVehicleWidthCm)
          : null,
        maxVehicleHeightCm: draft.maxVehicleHeightCm
          ? Number(draft.maxVehicleHeightCm)
          : null,
        dimensionsSource: "host_reported",
        id: editingId ?? `host-${ownerId}-${Date.now()}`,
        ownerId,
        identityCheck: "demo_format_only",
        status: "in_review",
        source: "host",
        listingMode: previous?.listingMode,
        reviewNote: "",
        updatedAt: new Date().toISOString(),
        location: draft.verifiedLocation,
      };
      let next: DemoHostSpot[];
      if (previous?.storage === "supabase") {
        await updateHostParkingSpace(saved);
        next = await loadDemoHostSpots();
      } else if (previous) {
        next = all
          .filter((spot) => spot.storage !== "supabase")
          .map((spot) => (spot.id === saved.id ? saved : spot));
        await saveDemoHostSpots(next);
      } else {
        await createHostParkingSpace(saved);
        next = await loadDemoHostSpots();
      }
      setSpots(
        next.filter(
          (spot) => spot.ownerId === ownerId && spot.source === "host",
        ),
      );
      setHostAccountActive(true);
      setActiveExperience("host");
      void activateDemoHostAccount(ownerId).catch(() => undefined);
      setShowForm(false);
      setEditingId(null);
      setDni("");
    } catch {
      setError(
        "No pudimos guardar tu publicación en Supabase. Revisá que la migración del catálogo esté aplicada e intentá de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const searchGarageAddress = (value: string) => {
    update("address", value);
    update("verifiedLocation", null);
    setAddressSuggestions([]);
    setAddressLookupError("");
    if (addressSearchTimer.current) clearTimeout(addressSearchTimer.current);
    if (value.trim().length < 3) return;
    addressSearchTimer.current = setTimeout(() => {
      const token = createMapsSessionToken();
      addressSessionToken.current = token;
      void autocompleteMapsPlace(value.trim(), token, deviceLocation)
        .then(setAddressSuggestions)
        .catch(() =>
          setAddressLookupError(
            "No pude buscar esa dirección. Revisá la conexión o seguí intentando.",
          ),
        );
    }, 350);
  };

  const confirmGarageAddress = async (suggestion: MapsPlaceSuggestion) => {
    if (!addressSessionToken.current) return;
    setResolvingAddress(true);
    setAddressLookupError("");
    try {
      const resolved = await resolveMapsPlace(
        suggestion.placeId,
        addressSessionToken.current,
      );
      setDraft((current) => ({
        ...current,
        address: resolved.address,
        verifiedLocation: resolved.location,
      }));
      setAddressSuggestions([]);
      addressSessionToken.current = "";
    } catch {
      setAddressLookupError(
        "Google Maps no pudo confirmar esa dirección. Elegí otra coincidencia o volvé a buscar.",
      );
    } finally {
      setResolvingAddress(false);
    }
  };

  const changeStatus = async (
    spot: DemoHostSpot,
    status: DemoHostSpot["status"],
  ) => {
    if (!ownerId) return;
    setBusy(true);
    try {
      let next: DemoHostSpot[];
      if (spot.storage === "supabase") {
        await updateHostParkingSpaceStatus(
          spot.id,
          status === "approved" ? "in_review" : status,
        );
        next = await loadDemoHostSpots();
      } else {
        const all = await loadDemoHostSpots();
        next = all
          .filter((item) => item.storage !== "supabase")
          .map((item) =>
            item.id === spot.id
              ? { ...item, status, updatedAt: new Date().toISOString() }
              : item,
          );
        await saveDemoHostSpots(next);
      }
      setSpots(
        next.filter(
          (item) => item.ownerId === ownerId && item.source === "host",
        ),
      );
    } catch {
      setError("No pudimos actualizar el estado de la publicación.");
    } finally {
      setBusy(false);
    }
  };

  const reportAvailability = async (
    spot: DemoHostSpot,
    availableSpaces: number,
  ) => {
    if (spot.storage !== "supabase" || spot.status !== "approved") {
      Alert.alert(
        "No se puede actualizar",
        "Solo las publicaciones aprobadas y guardadas en Izipark pueden informar disponibilidad.",
      );
      return;
    }
    if (availableSpaces > Number(spot.capacity)) {
      Alert.alert(
        "Revisá la cantidad",
        `Este garage tiene capacidad declarada para ${spot.capacity} vehículos.`,
      );
      return;
    }
    setBusy(true);
    try {
      await reportHostParkingAvailability(spot.id, availableSpaces);
      const refreshed = await loadDemoHostSpots();
      setSpots(
        refreshed.filter(
          (item) => item.ownerId === ownerId && item.source === "host",
        ),
      );
      Alert.alert(
        "Disponibilidad informada",
        "El reporte se mostrará como declarado por vos durante 10 minutos. No es una confirmación de un operador.",
      );
    } catch (caught) {
      Alert.alert(
        "No se pudo informar",
        caught instanceof Error
          ? caught.message
          : "Probá de nuevo en un momento.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <Screen scrollable contentStyle={styles.content}>
        <Action label="Volver" variant="secondary" onPress={() => navigation.goBack()} />
        <View style={styles.brandRow}>
          <BrandMark />
          <AppText variant="label">IZIPARK</AppText>
        </View>
        <Surface elevated style={[styles.hero, darkMode && styles.heroDark]}>
          <AppText color="onPrimary" variant="display">
            Publicá tu cochera.
          </AppText>
          <AppText color="onPrimaryMuted">
            Iniciá sesión o creá una cuenta Izipark para completar la
            publicación.
          </AppText>
        </Surface>
        <Surface style={styles.notice}>
          <AppText variant="bodyStrong">Datos de publicación</AppText>
          <AppText color="muted" variant="caption">
            Te vamos a pedir datos de identidad y del garage para enviar la
            ficha a revisión.
          </AppText>
        </Surface>
        <Action
          label="Iniciar sesión"
          onPress={() =>
            navigation.navigate("CustomerAccess", {
              mode: "sign-in",
              afterAuthRoute: "HostSetup",
            })
          }
        />
        <Action
          label="Crear cuenta"
          variant="secondary"
          onPress={() =>
            navigation.navigate("CustomerAccess", {
              mode: "sign-up",
              afterAuthRoute: "HostSetup",
            })
          }
        />
      </Screen>
    );
  }

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Action label="Volver" variant="secondary" onPress={() => navigation.goBack()} />
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label">IZIPARK · ANFITRIÓN</AppText>
      </View>
      <Surface elevated style={[styles.hero, darkMode && styles.heroDark]}>
        <AppText color="onPrimary" variant="caption">
          ESPACIO PARA ANFITRIONES
        </AppText>
        <AppText color="onPrimary" variant="display">
          Tus garages
        </AppText>
        <AppText color="onPrimaryMuted">Publicá y administrá tus espacios.</AppText>
      </Surface>
      {!showForm ? (
        <>
          <Surface style={[styles.notice, darkMode && styles.noticeDark]}>
            <AppIcon name="info" size={17} color={darkMode ? darkColors.accent : colors.primary} />
            <AppText color="muted" variant="caption" style={styles.noticeCopy}>
              Revisión manual · aprobación no confirma disponibilidad
            </AppText>
          </Surface>
          <Action
            label="Consultar Copilot"
            icon={<AppIcon name="microphone" size={17} color={colors.primary} />}
            variant="secondary"
            onPress={() =>
              navigation.navigate("Copilot", {
                hostMode: true,
                initialPrompt: "¿Qué tengo pendiente con mis publicaciones?",
              })
            }
          />
          {loading ? (
            <StatePanel
              kind="loading"
              title="Cargando tus publicaciones"
              description="Un momento, estamos actualizando tus garages."
            />
          ) : null}
          {spots.map((spot) => (
            <SpotOwnerCard
              key={spot.id}
              spot={spot}
              busy={busy}
              darkMode={darkMode}
              onEdit={() => startEdit(spot)}
              onPause={() => void changeStatus(spot, "paused")}
              onResume={() => void changeStatus(spot, "approved")}
              onArchive={() => void changeStatus(spot, "archived")}
              onReportAvailability={(count) =>
                void reportAvailability(spot, count)
              }
              reporting={busy}
            />
          ))}
          {!spots.length && !loading ? (
            <StatePanel
              kind="empty"
              title="Sin publicaciones"
              description="Agregá tu primer garage."
            />
          ) : null}
          <Action
            label="Nueva publicación"
            icon={<AppIcon name="garage" size={17} color={colors.onPrimary} />}
            onPress={startNew}
          />
          <Action
            label="Simular revisión"
            icon={<AppIcon name="info" size={17} color={colors.primary} />}
            variant="secondary"
            onPress={() => navigation.navigate("HostReview")}
          />
          <Action
            label="Mapa de garages"
            icon={<AppIcon name="garage" size={17} color={colors.primary} />}
            variant="secondary"
            onPress={() => navigation.navigate("HostHome")}
          />
        </>
      ) : (
        <>
          <Surface
            style={[styles.progressCard, darkMode && styles.sectionDark]}
          >
            <View style={styles.progressHeading}>
              <AppText variant="label">PASO {formStep + 1} DE 4</AppText>
              <AppText color="muted" variant="caption">
                {
                  [
                    "Tus datos",
                    "Ubicación del garage",
                    "Capacidad y condiciones",
                    "Revisar publicación",
                  ][formStep]
                }
              </AppText>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${((formStep + 1) / 4) * 100}%` },
                ]}
              />
            </View>
          </Surface>
          {formStep === 0 ? (
            <Surface style={styles.section}>
              <AppText variant="title">1 · Tus datos</AppText>
              <AppText color="muted" variant="caption">
                La cuenta queda asociada a tu sesión. Solo se guarda el estado
                simulado de identidad; no guardamos el número de DNI.
              </AppText>
              <View style={styles.row}>
                <View style={styles.half}>
                  <TextField
                    label="Nombre"
                    value={draft.ownerName}
                    onChangeText={(v) => update("ownerName", v)}
                    placeholder="Tu nombre"
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    label="Apellido"
                    value={draft.ownerLastName}
                    onChangeText={(v) => update("ownerLastName", v)}
                    placeholder="Tu apellido"
                  />
                </View>
              </View>
              <TextField
                label="DNI de prueba"
                value={dni}
                onChangeText={(v) => setDni(v.replace(/\D/g, "").slice(0, 8))}
                placeholder="30123456"
                keyboardType="number-pad"
                hint="No pongas tu DNI real. Solo comprobamos el formato en esta demo."
              />
              <TextField
                label="Email de contacto"
                value={draft.contactEmail}
                onChangeText={(v) => update("contactEmail", v)}
                placeholder="nombre@correo.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </Surface>
          ) : null}
          {formStep === 1 ? (
            <Surface style={styles.section}>
              <AppText variant="title">2 · Información del garage</AppText>
              <TextField
                label="Nombre para mostrar"
                value={draft.garageName}
                onChangeText={(v) => update("garageName", v)}
                placeholder="Ej.: Garage del Centro"
              />
              <TextField
                label="Dirección exacta"
                value={draft.address}
                onChangeText={searchGarageAddress}
                placeholder="Calle y altura"
                hint={
                  draft.verifiedLocation
                    ? `Ubicación confirmada con Google Maps · ${draft.verifiedLocation.latitude.toFixed(5)}, ${draft.verifiedLocation.longitude.toFixed(5)}`
                    : "Escribí y elegí una coincidencia para fijar la ubicación real."
                }
              />
              {addressLookupError ? (
                <AppText variant="caption" style={styles.error}>
                  {addressLookupError}
                </AppText>
              ) : null}
              {addressSuggestions.map((suggestion) => (
                <Action
                  key={suggestion.placeId}
                  label={`${suggestion.name} · ${suggestion.address}`}
                  variant="secondary"
                  disabled={resolvingAddress}
                  onPress={() => void confirmGarageAddress(suggestion)}
                />
              ))}
              <TextField
                label="Localidad"
                value={draft.locality}
                onChangeText={(v) => update("locality", v)}
                placeholder="Rosario"
              />
              <AppText variant="label">
                Zona de referencia para el catálogo demo
              </AppText>
              <View style={styles.choiceColumn}>
                {destinations.map((destination) => (
                  <Action
                    key={destination.id}
                    label={destination.name}
                    variant={
                      draft.referenceDestinationId === destination.id
                        ? "primary"
                        : "secondary"
                    }
                    onPress={() =>
                      update("referenceDestinationId", destination.id)
                    }
                  />
                ))}
              </View>
              <TextField
                label="Distancia aproximada a esa referencia · metros"
                value={draft.destinationDistanceMeters}
                onChangeText={(v) =>
                  update(
                    "destinationDistanceMeters",
                    v.replace(/\D/g, "").slice(0, 5),
                  )
                }
                placeholder="300"
                keyboardType="number-pad"
                hint="La ubicación del mapa seguirá marcada como aproximada hasta verificarla."
              />
            </Surface>
          ) : null}
          {formStep === 2 ? (
            <Surface style={styles.section}>
              <AppText variant="title">3 · Capacidad y condiciones</AppText>
              <AppText variant="label">Tipo de espacio</AppText>
              <View style={styles.choiceRow}>
                <Action
                  label="Cochera privada"
                  variant={
                    draft.garageType === "private" ? "primary" : "secondary"
                  }
                  onPress={() => update("garageType", "private")}
                  style={styles.choice}
                />
                <Action
                  label="Estacionamiento"
                  variant={
                    draft.garageType === "traditional" ? "primary" : "secondary"
                  }
                  onPress={() => update("garageType", "traditional")}
                  style={styles.choice}
                />
              </View>
              <AppText variant="label">Cobertura</AppText>
              <View style={styles.choiceRow}>
                <Action
                  label="Techado"
                  variant={
                    draft.covered === "covered" ? "primary" : "secondary"
                  }
                  onPress={() => update("covered", "covered")}
                  style={styles.choice}
                />
                <Action
                  label="Descubierto"
                  variant={draft.covered === "open" ? "primary" : "secondary"}
                  onPress={() => update("covered", "open")}
                  style={styles.choice}
                />
              </View>
              <TextField
                label="Capacidad"
                value={draft.capacity}
                onChangeText={(v) =>
                  update("capacity", v.replace(/\D/g, "").slice(0, 3))
                }
                placeholder="Cantidad de vehículos"
                keyboardType="number-pad"
              />
              <AppText variant="label">Límites del espacio · cm</AppText>
              <AppText color="muted" variant="caption">
                Declarados por el anfitrión; Izipark no los considera
                verificados hasta una revisión.
              </AppText>
              <View style={styles.row}>
                <View style={styles.half}>
                  <TextField
                    label="Largo máximo"
                    value={draft.maxVehicleLengthCm}
                    onChangeText={(v) =>
                      update(
                        "maxVehicleLengthCm",
                        v.replace(/\D/g, "").slice(0, 4),
                      )
                    }
                    placeholder="450"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    label="Ancho máximo"
                    value={draft.maxVehicleWidthCm}
                    onChangeText={(v) =>
                      update(
                        "maxVehicleWidthCm",
                        v.replace(/\D/g, "").slice(0, 4),
                      )
                    }
                    placeholder="190"
                    keyboardType="number-pad"
                  />
                </View>
              </View>
              <TextField
                label="Altura máxima · cm"
                value={draft.maxVehicleHeightCm}
                onChangeText={(v) =>
                  update("maxVehicleHeightCm", v.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="200"
                keyboardType="number-pad"
              />
              <TextField
                label="Horarios de entrada y salida"
                value={draft.schedule}
                onChangeText={(v) => update("schedule", v)}
                placeholder="Ej.: todos los días, 06:00 a 22:00"
              />
              <View style={styles.row}>
                <View style={styles.half}>
                  <TextField
                    label="Tarifa por hora · ARS"
                    value={draft.hourlyRate}
                    onChangeText={(v) =>
                      update("hourlyRate", v.replace(/\D/g, ""))
                    }
                    placeholder="7000"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    label="Tarifa semanal · ARS"
                    value={draft.weeklyRate}
                    onChangeText={(v) =>
                      update("weeklyRate", v.replace(/\D/g, ""))
                    }
                    placeholder="200000"
                    keyboardType="number-pad"
                  />
                </View>
              </View>
              <TextField
                label="Reglas de acceso"
                value={draft.accessRules}
                onChangeText={(v) => update("accessRules", v)}
                placeholder="Altura máxima, portón, aviso previo…"
                multiline
              />
              <TextField
                label="Restricciones"
                value={draft.restrictions}
                onChangeText={(v) => update("restrictions", v)}
                placeholder="Altura, ancho, tipos de vehículo…"
                multiline
              />
              <TextField
                label="Descripción y referencias"
                value={draft.description}
                onChangeText={(v) => update("description", v)}
                placeholder="Cómo identificar el ingreso y qué ofrece el lugar"
                multiline
              />
              <AppText variant="label">
                Fotos necesarias para revisión · simulación
              </AppText>
              <AppText color="muted" variant="caption">
                No se carga ninguna imagen real. Estas marcas solo permiten
                recorrer el flujo de revisión.
              </AppText>
              <View style={styles.choiceRow}>
                <Action
                  label={
                    draft.demoPhotos.entry
                      ? "Ingreso adjunto"
                      : "Adjuntar foto de ingreso"
                  }
                  variant={draft.demoPhotos.entry ? "primary" : "secondary"}
                  onPress={() =>
                    update("demoPhotos", {
                      ...draft.demoPhotos,
                      entry: !draft.demoPhotos.entry,
                    })
                  }
                  style={styles.choice}
                />
                <Action
                  label={
                    draft.demoPhotos.parkingArea
                      ? "Espacio adjunto"
                      : "Adjuntar foto del espacio"
                  }
                  variant={
                    draft.demoPhotos.parkingArea ? "primary" : "secondary"
                  }
                  onPress={() =>
                    update("demoPhotos", {
                      ...draft.demoPhotos,
                      parkingArea: !draft.demoPhotos.parkingArea,
                    })
                  }
                  style={styles.choice}
                />
              </View>
            </Surface>
          ) : null}
          {formStep === 3 ? (
            <Surface style={styles.notice}>
              <AppText variant="title">Revisá antes de enviar</AppText>
              <AppText color="muted" variant="caption">
                Se enviará una publicación de prueba. No aparece en el catálogo
                hasta que la apruebe el administrador simulado.
              </AppText>
              <View style={styles.reviewRow}>
                <AppText color="muted" variant="caption">
                  GARAGE
                </AppText>
                <AppText variant="label">
                  {draft.garageName || "Sin nombre"}
                </AppText>
                <AppText color="muted" variant="caption" numberOfLines={2}>
                  {[draft.address, draft.locality]
                    .filter(Boolean)
                    .join(" · ") || "Sin dirección"}
                </AppText>
              </View>
              <View style={styles.reviewRow}>
                <AppText color="muted" variant="caption">
                  CAPACIDAD Y MODALIDAD
                </AppText>
                <AppText variant="label">
                  {draft.capacity || "—"} lugares ·{" "}
                  {draft.covered === "covered" ? "techado" : "descubierto"} ·{" "}
                  {draft.garageType === "private"
                    ? "cochera privada"
                    : "estacionamiento"}
                </AppText>
              </View>
              <View style={styles.reviewRow}>
                <AppText color="muted" variant="caption">
                  TARIFAS DECLARADAS
                </AppText>
                <AppText variant="label">
                  ${draft.hourlyRate || "—"}/h · ${draft.weeklyRate || "—"}
                  /semana
                </AppText>
              </View>
              {error ? (
                <AppText
                  accessibilityRole="alert"
                  variant="caption"
                  style={[styles.error, darkMode && styles.errorDark]}
                >
                  {error}
                </AppText>
              ) : null}
            </Surface>
          ) : null}
          {error && formStep < 3 ? (
            <AppText
              accessibilityRole="alert"
              variant="caption"
              style={[styles.error, darkMode && styles.errorDark]}
            >
              {error}
            </AppText>
          ) : null}
          <View style={styles.formActions}>
            {formStep > 0 ? (
              <Action
                disabled={busy}
                label="Atrás"
                variant="secondary"
                onPress={() => {
                  setError("");
                  setFormStep((current) => Math.max(0, current - 1));
                }}
                style={styles.formAction}
              />
            ) : (
              <Action
                disabled={busy}
                label="Cancelar"
                variant="secondary"
                onPress={() => {
                  setShowForm(false);
                  setEditingId(null);
                  setError("");
                }}
                style={styles.formAction}
              />
            )}
            <Action
              disabled={busy}
              label={
                formStep === 3
                  ? busy
                    ? "Enviando…"
                    : "Enviar a revisión"
                  : "Continuar"
              }
              onPress={() => (formStep === 3 ? void submit() : continueForm())}
              style={styles.formAction}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function SpotOwnerCard({
  spot,
  busy,
  darkMode,
  onEdit,
  onPause,
  onResume,
  onArchive,
  onReportAvailability,
  reporting,
}: {
  spot: DemoHostSpot;
  busy: boolean;
  darkMode: boolean;
  onEdit: () => void;
  onPause: () => void;
  onResume: () => void;
  onArchive: () => void;
  onReportAvailability: (count: number) => void;
  reporting: boolean;
}) {
  const [editingAvailability, setEditingAvailability] = useState(false);
  const [availableSpacesText, setAvailableSpacesText] = useState(
    spot.availableSpaces == null ? "" : String(spot.availableSpaces),
  );
  const labels: Record<DemoHostSpot["status"], string> = {
    draft: "Borrador",
    in_review: "En revisión",
    changes_requested: "Necesita cambios",
    approved:
      spot.listingMode === "informational"
        ? "Aprobada · informativa"
        : "Aprobada · reservable",
    paused: "Pausada",
    archived: "Archivada",
  };
  const isApproved = spot.status === "approved";
  const isInReview = spot.status === "in_review";
  const needsChanges = spot.status === "changes_requested";
  const statusTone = isApproved
    ? "published"
    : isInReview
      ? "pending"
      : needsChanges
        ? "changes"
        : "neutral";
  return (
    <Surface style={[styles.spotCard, darkMode && styles.spotCardDark]}>
      <View style={styles.spotHeading}>
        <View style={[styles.spotIcon, darkMode && styles.spotIconDark]}>
          <AppIcon name="garage" size={20} color={colors.primary} />
        </View>
        <View style={styles.spotHeadingCopy}>
          <AppText variant="title" numberOfLines={1}>
            {spot.garageName}
          </AppText>
          <AppText color="muted" variant="caption" numberOfLines={1}>
            {spot.address} · {spot.locality}
          </AppText>
        </View>
        <StatusBadge label={labels[spot.status]} tone={statusTone} />
      </View>
      {spot.reviewNote ? (
        <View style={[styles.reviewNote, darkMode && styles.reviewNoteDark]}>
          <AppIcon
            name="info"
            size={15}
            color={darkMode ? darkColors.accent : colors.accent}
          />
          <AppText
            color="muted"
            variant="caption"
            style={styles.reviewNoteCopy}
          >
            {spot.reviewNote}
          </AppText>
        </View>
      ) : null}
      {isApproved && spot.storage === "supabase" ? (
        <View style={styles.availabilityReport}>
          <AppText color="muted" variant="caption">
            {spot.availabilityUpdatedAt &&
            spot.availableSpaces != null &&
            Date.now() - Date.parse(spot.availabilityUpdatedAt) < 10 * 60_000
              ? `Informaste ${spot.availableSpaces} de ${spot.capacity} lugares libres a las ${new Date(spot.availabilityUpdatedAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}. El dato vence en 10 minutos.`
              : "Sin reporte de disponibilidad vigente. La capacidad no indica lugares libres."}
          </AppText>
          {editingAvailability ? (
            <>
              <TextField
                label={`Lugares libres · capacidad ${spot.capacity}`}
                value={availableSpacesText}
                onChangeText={(value) =>
                  setAvailableSpacesText(value.replace(/\D/g, "").slice(0, 5))
                }
                keyboardType="number-pad"
                placeholder="0"
              />
              <View style={styles.spotActions}>
                <Action
                  disabled={
                    reporting ||
                    availableSpacesText === "" ||
                    Number(availableSpacesText) > Number(spot.capacity)
                  }
                  label={reporting ? "Informando…" : "Confirmar reporte"}
                  onPress={() => {
                    onReportAvailability(Number(availableSpacesText));
                    setEditingAvailability(false);
                  }}
                  style={styles.spotAction}
                />
                <Action
                  label="Cancelar"
                  variant="secondary"
                  onPress={() => setEditingAvailability(false)}
                  style={styles.spotAction}
                />
              </View>
            </>
          ) : (
            <Action
              disabled={reporting}
              label="Actualizar lugares libres"
              variant="secondary"
              onPress={() => setEditingAvailability(true)}
            />
          )}
        </View>
      ) : null}
      <View style={styles.spotActions}>
        {spot.status !== "archived" ? (
          <Action
            disabled={busy}
            label="Editar"
            variant="secondary"
            onPress={onEdit}
            style={styles.spotAction}
          />
        ) : null}
        {spot.status === "approved" ? (
          <Action
            disabled={busy}
            label="Pausar"
            variant="secondary"
            onPress={onPause}
            style={styles.spotAction}
          />
        ) : null}
        {spot.status === "paused" ? (
          <Action
            disabled={busy}
            label={
              spot.storage === "supabase" ? "Enviar a revisión" : "Reactivar"
            }
            onPress={onResume}
            style={styles.spotAction}
          />
        ) : null}
        {spot.status !== "archived" ? (
          <Action
            disabled={busy}
            label="Archivar"
            variant="secondary"
            onPress={onArchive}
            style={styles.spotAction}
          />
        ) : null}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  hero: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  heroDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  section: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.resultCard },
  sectionDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  progressCard: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  progressHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  progressTrack: {
    height: 5,
    overflow: "hidden",
    borderRadius: radii.full,
    backgroundColor: colors.border,
  },
  progressFill: {
    height: "100%",
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  reviewRow: {
    gap: 3,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  formActions: { flexDirection: "row", gap: spacing.sm },
  formAction: { flex: 1 },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.primaryMuted,
  },
  noticeCopy: { flex: 1 },
  noticeDark: {
    backgroundColor: darkColors.surfaceMuted,
    borderColor: darkColors.border,
  },
  spotCard: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.lg,
    backgroundColor: colors.resultCard,
  },
  spotCardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  spotHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  spotIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  spotIconDark: { backgroundColor: darkColors.primaryMuted },
  spotHeadingCopy: { flex: 1, minWidth: 0, gap: 3 },
  reviewNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.warningSurface,
  },
  reviewNoteDark: { backgroundColor: darkColors.warningSurface },
  reviewNoteCopy: { flex: 1 },
  spotActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  availabilityReport: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  spotAction: {
    flex: 1,
    minWidth: 100,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
  },
  error: { color: colors.danger },
  errorDark: { color: darkColors.danger },
  row: { flexDirection: "row", gap: spacing.md },
  choiceRow: { flexDirection: "row", gap: spacing.sm },
  choiceColumn: { gap: spacing.sm },
  choice: { flex: 1, paddingHorizontal: spacing.sm },
  half: { flex: 1, minWidth: 0 },
});
