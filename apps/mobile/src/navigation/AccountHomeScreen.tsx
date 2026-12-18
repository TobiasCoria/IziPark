import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, Pressable, StyleSheet, Switch, View } from "react-native";
import * as Speech from "expo-speech";
import type { Voice } from "expo-speech";

import { useAuth } from "../auth/AuthProvider";
import type { AccountDeletionRequest, UserProfile } from "../auth/AuthProvider";
import type { Vehicle, VehicleInput } from "../auth/AuthProvider";
import {
  Action,
  AnimatedPressable,
  AppIcon,
  AppText,
  BrandMark,
  Entrance,
  Screen,
  Surface,
  TextField,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import { AccountExperienceTabs } from "./AccountExperienceTabs";
import {
  COPILOT_SPEECH_VOICE_KEY,
  COPILOT_VOICE_PREFERENCE_KEY,
  COPILOT_SPEECH_VOLUME,
  getAndroidSpanishVoices,
  getDefaultAndroidSpanishVoice,
  getSpanishVoiceLocaleLabel,
} from "./speechPreferences";
import type { DemoWallet } from "./demoWallet";
import { getDemoWalletBalance, loadDemoWallet } from "./demoWallet";
import type { RootStackScreenProps } from "./types";

const emptyProfile: UserProfile = {
  first_name: "",
  last_name: "",
  birth_date: "",
  locality: "",
  car_model: "",
};

const emptyVehicleForm: VehicleInput = {
  plate: "",
  make: "",
  model: "",
  length_cm: null,
  width_cm: null,
  height_cm: null,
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

interface DemoPaymentForm {
  alias: string;
  cardholder: string;
  number: string;
  expiration: string;
  securityCode: string;
}

const emptyDemoPaymentForm: DemoPaymentForm = {
  alias: "",
  cardholder: "",
  number: "",
  expiration: "",
  securityCode: "",
};

export function AccountHomeScreen({
  navigation,
}: RootStackScreenProps<"AccountHome">) {
  const {
    session,
    signOut,
    signOutLocally,
    loadProfile,
    updateProfile,
    loadVehicles,
    createVehicle,
    updateVehicle,
    setDefaultVehicle,
    deleteVehicle,
    requestEmailLink,
    verifyEmailCode,
    loadAccountDeletionRequest,
    requestAccountDeletion,
    suspendAccountAccess,
  } = useAuth();
  const {
    hostAccountActive,
    darkMode,
    setDarkMode,
    setHostAccountActive,
    activeExperience,
    setActiveExperience,
    setProfileName,
    setDestinationChosen,
  } = useAppExperience();
  const phone = session?.user.phone ?? "";
  const email = session?.user.email ?? "";
  const emailVerified = Boolean(session?.user.email_confirmed_at);
  const paymentMethodsKey = session?.user.id
    ? `izipark:demo-payment-methods:${session.user.id}`
    : null;
  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [savedProfile, setSavedProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);
  const [vehicleBusy, setVehicleBusy] = useState(false);
  const [vehicleForm, setVehicleForm] =
    useState<VehicleInput>(emptyVehicleForm);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehicleMessage, setVehicleMessage] = useState("");
  const [vehicleError, setVehicleError] = useState("");
  const [paymentMethods, setPaymentMethods] = useState<DemoPaymentMethod[]>([]);
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(true);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentForm, setPaymentForm] =
    useState<DemoPaymentForm>(emptyDemoPaymentForm);
  const [preferencesExpanded, setPreferencesExpanded] = useState(false);
  const [profileGroupExpanded, setProfileGroupExpanded] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailPasswordConfirm, setEmailPasswordConfirm] = useState("");
  const [savedAccess, setSavedAccess] = useState({
    email: "",
    password: "",
    passwordConfirm: "",
  });
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [accountDeletionRequest, setAccountDeletionRequest] =
    useState<AccountDeletionRequest | null>(null);
  const [wallet, setWallet] = useState<DemoWallet>({
    movements: [],
    cbuLastFour: null,
  });
  const [loadingWallet, setLoadingWallet] = useState(true);
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [accountActionError, setAccountActionError] = useState("");
  const [spanishVoices, setSpanishVoices] = useState<Voice[]>([]);
  const [selectedSpeechVoiceId, setSelectedSpeechVoiceId] = useState("");
  const [speechVoiceLoading, setSpeechVoiceLoading] = useState(true);
  const [speechPreviewingVoiceId, setSpeechPreviewingVoiceId] = useState("");
  const [speechPreferencesExpanded, setSpeechPreferencesExpanded] =
    useState(false);
  const [briefVoiceReplies, setBriefVoiceReplies] = useState(true);
  const [speechVoiceError, setSpeechVoiceError] = useState("");
  const [expandedSections, setExpandedSections] = useState({
    access: false,
    profile: false,
    vehicles: false,
    payments: false,
    lifecycle: false,
  });
  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  };
  const hasProfileChanges =
    savedProfile !== null && !areProfilesEqual(profile, savedProfile);
  const hasAccessChanges =
    pendingEmail.trim().toLowerCase() !== savedAccess.email ||
    emailPassword !== savedAccess.password ||
    emailPasswordConfirm !== savedAccess.passwordConfirm;
  const selectedSpeechVoiceIndex = spanishVoices.findIndex(
    (voice) => voice.identifier === selectedSpeechVoiceId,
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      getAndroidSpanishVoices(),
      AsyncStorage.getItem(COPILOT_SPEECH_VOICE_KEY),
      AsyncStorage.getItem(COPILOT_VOICE_PREFERENCE_KEY),
    ])
      .then(([voices, savedVoiceId, savedBriefPreference]) => {
        if (!active) return;
        setSpanishVoices(voices);
        const selectedVoice =
          voices.find((voice) => voice.identifier === savedVoiceId) ??
          getDefaultAndroidSpanishVoice(voices);
        setSelectedSpeechVoiceId(selectedVoice?.identifier ?? "");
        if (savedBriefPreference !== null) {
          setBriefVoiceReplies(savedBriefPreference === "brief");
        }
      })
      .catch(() => {
        if (active) {
          setSpeechVoiceError(
            "No pudimos cargar las voces de Android. Revisá el motor de texto a voz del dispositivo.",
          );
        }
      })
      .finally(() => {
        if (active) setSpeechVoiceLoading(false);
      });
    return () => {
      active = false;
      void Speech.stop();
    };
  }, []);

  const chooseSpeechVoice = (voice: Voice) => {
    setSelectedSpeechVoiceId(voice.identifier);
    setSpeechVoiceError("");
    void AsyncStorage.setItem(COPILOT_SPEECH_VOICE_KEY, voice.identifier).catch(
      () => setSpeechVoiceError("No pudimos guardar esta voz en el dispositivo."),
    );
  };

  const previewSpeechVoice = async (voice: Voice) => {
    try {
      await Speech.stop();
      setSpeechPreviewingVoiceId(voice.identifier);
      Speech.speak("Hola, soy el Copilot de Izipark. ¿A dónde querés ir?", {
        language: voice.language || "es-AR",
        voice: voice.identifier,
        rate: 0.92,
        pitch: 1,
        volume: COPILOT_SPEECH_VOLUME,
        onDone: () => setSpeechPreviewingVoiceId(""),
        onStopped: () => setSpeechPreviewingVoiceId(""),
        onError: () => {
          setSpeechPreviewingVoiceId("");
          setSpeechVoiceError("Android no pudo reproducir esta voz.");
        },
      });
    } catch {
      setSpeechPreviewingVoiceId("");
      setSpeechVoiceError("Android no pudo reproducir esta voz.");
    }
  };

  const toggleBriefVoiceReplies = (enabled: boolean) => {
    setBriefVoiceReplies(enabled);
    void AsyncStorage.setItem(
      COPILOT_VOICE_PREFERENCE_KEY,
      enabled ? "brief" : "full",
    ).catch(() =>
      setSpeechVoiceError("No pudimos guardar esta preferencia en el dispositivo."),
    );
  };

  useEffect(() => {
    let active = true;
    void loadAccountDeletionRequest()
      .then((request) => {
        if (active) setAccountDeletionRequest(request);
      })
      .catch(() => {
        if (active) {
          setAccountActionError(
            "No pudimos consultar el estado de tu solicitud de baja.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [loadAccountDeletionRequest]);

  useFocusEffect(
    useCallback(() => {
      const userId = session?.user.id;
      if (!userId) {
        setLoadingWallet(false);
        return;
      }
      let active = true;
      void loadDemoWallet(userId)
        .then((saved) => {
          if (active) setWallet(saved);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setLoadingWallet(false);
        });
      return () => {
        active = false;
      };
    }, [session?.user.id]),
  );

  useEffect(() => {
    let active = true;
    void loadProfile()
      .then((nextProfile) => {
        if (active) {
          setProfile(nextProfile);
          setSavedProfile(nextProfile);
          setProfileName(nextProfile.first_name);
        }
      })
      .catch(() => {
        if (active) {
          setSavedProfile(emptyProfile);
          setProfileError(
            "No pudimos cargar tus datos. Revisá que la migración de perfiles esté aplicada.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  useEffect(() => {
    let active = true;
    void loadVehicles()
      .then((nextVehicles) => {
        if (active) setVehicles(nextVehicles);
      })
      .catch(() => {
        if (active) {
          setVehicleError(
            "No pudimos cargar tus vehículos. Revisá que la migración esté aplicada.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingVehicles(false);
      });
    return () => {
      active = false;
    };
  }, [loadVehicles]);

  useEffect(() => {
    let active = true;
    if (!paymentMethodsKey) {
      setPaymentMethods([]);
      setLoadingPaymentMethods(false);
      return;
    }

    setLoadingPaymentMethods(true);
    void AsyncStorage.getItem(paymentMethodsKey)
      .then((stored) => {
        if (!active) return;
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        setPaymentMethods(
          Array.isArray(parsed) ? parsed.filter(isDemoPaymentMethod) : [],
        );
      })
      .catch(() => {
        if (active) {
          setPaymentError("No pudimos cargar tus tarjetas.");
        }
      })
      .finally(() => {
        if (active) setLoadingPaymentMethods(false);
      });

    return () => {
      active = false;
    };
  }, [paymentMethodsKey]);

  const handleSignOut = async () => {
    try {
      await signOut();
      setProfileName("");
      setDestinationChosen(false);
      setHostAccountActive(false);
      setActiveExperience("client");
      navigation.reset({ index: 0, routes: [{ name: "Welcome" }] });
    } catch {
      Alert.alert(
        "No pudimos cerrar sesión",
        "Revisá la conexión e intentá de nuevo.",
      );
    }
  };

  const handleRequestAccountDeletion = async () => {
    setAccountActionBusy(true);
    setAccountActionError("");
    try {
      const request = await requestAccountDeletion();
      setAccountDeletionRequest(request);
    } catch {
      setAccountActionError(
        "No pudimos registrar la solicitud. Revisá la conexión e intentá de nuevo.",
      );
    } finally {
      setAccountActionBusy(false);
    }
  };

  const confirmAccountDeletionRequest = () => {
    Alert.alert(
      "Solicitar la baja",
      "Vamos a registrar tu solicitud para que pueda revisarse. Esta acción no elimina tu cuenta ni tus datos ahora.",
      [
        { text: "Seguir en Izipark", style: "cancel" },
        {
          text: "Enviar solicitud",
          onPress: () => void handleRequestAccountDeletion(),
        },
      ],
    );
  };

  const suspendNewAccess = async () => {
    setAccountActionBusy(true);
    setAccountActionError("");
    try {
      await suspendAccountAccess();
      await signOutLocally();
      setProfileName("");
      setDestinationChosen(false);
      Alert.alert(
        "Acceso suspendido",
        "Se bloquearon los próximos inicios de sesión y cerramos la sesión de este dispositivo. Otras sesiones ya abiertas no se revocan.",
        [
          {
            text: "Entendido",
            onPress: () =>
              navigation.reset({ index: 0, routes: [{ name: "Welcome" }] }),
          },
        ],
      );
    } catch {
      setAccountActionBusy(false);
      setAccountActionError(
        "No pudimos suspender el acceso. No se aplicaron cambios; probá de nuevo.",
      );
    }
  };

  const confirmSuspendNewAccess = () => {
    Alert.alert(
      "Suspender nuevos accesos",
      "Se bloquearán los próximos inicios de sesión y cerraremos la sesión de este dispositivo. Otras sesiones ya abiertas no se revocan y tus datos no se eliminan.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Suspender acceso",
          style: "destructive",
          onPress: () => void suspendNewAccess(),
        },
      ],
    );
  };

  const saveProfile = async () => {
    setProfileError("");
    setProfileMessage("");
    const birthDate = profile.birth_date
      ? new Date(`${profile.birth_date}T00:00:00`)
      : null;
    if (
      profile.birth_date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(profile.birth_date) ||
        !birthDate ||
        Number.isNaN(birthDate.getTime()) ||
        birthDate.toISOString().slice(0, 10) !== profile.birth_date ||
        birthDate.getTime() > new Date().setHours(0, 0, 0, 0))
    ) {
      setProfileError(
        "Ingresá la fecha como AAAA-MM-DD, por ejemplo 1995-08-21.",
      );
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile(profile);
      setSavedProfile(profile);
      setProfileMessage("Guardamos los datos de tu perfil.");
    } catch {
      setProfileError(
        "No pudimos guardar el perfil. Confirmá que la migración esté aplicada y probá de nuevo.",
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const saveVehicle = async () => {
    setVehicleError("");
    setVehicleMessage("");
    const vehicle = {
      plate: normalizePlate(vehicleForm.plate),
      make: vehicleForm.make.trim(),
      model: vehicleForm.model.trim(),
      length_cm: vehicleForm.length_cm,
      width_cm: vehicleForm.width_cm,
      height_cm: vehicleForm.height_cm,
    };
    if (!/^[A-Z0-9]{5,12}$/.test(vehicle.plate)) {
      setVehicleError("Ingresá una patente de entre 5 y 12 letras o números.");
      return;
    }
    if (!vehicle.make || !vehicle.model) {
      setVehicleError("Completá la marca y el modelo del vehículo.");
      return;
    }
    if (
      [vehicle.length_cm, vehicle.width_cm, vehicle.height_cm].some(
        (value) =>
          value !== null &&
          (!Number.isInteger(value) || value < 100 || value > 1000),
      )
    ) {
      setVehicleError(
        "Las dimensiones deben estar entre 100 y 1.000 cm, o quedar vacías si no las conocés.",
      );
      return;
    }
    if (
      vehicles.some(
        (existing) =>
          existing.id !== editingVehicleId &&
          normalizePlate(existing.plate) === vehicle.plate,
      )
    ) {
      setVehicleError("Ya agregaste un vehículo con esa patente.");
      return;
    }

    setVehicleBusy(true);
    try {
      if (editingVehicleId) {
        await updateVehicle(editingVehicleId, vehicle);
        setVehicleMessage("Actualizamos el vehículo.");
      } else {
        await createVehicle(vehicle);
        setVehicleMessage("Agregamos el vehículo a tu cuenta.");
      }
      setVehicles(await loadVehicles());
      setVehicleForm(emptyVehicleForm);
      setEditingVehicleId(null);
    } catch {
      setVehicleError(
        "No pudimos guardar el vehículo. Revisá la conexión y que la migración esté aplicada.",
      );
    } finally {
      setVehicleBusy(false);
    }
  };

  const editVehicle = (vehicle: Vehicle) => {
    setEditingVehicleId(vehicle.id);
    setVehicleForm({
      plate: vehicle.plate,
      make: vehicle.make,
      model: vehicle.model,
      length_cm: vehicle.length_cm,
      width_cm: vehicle.width_cm,
      height_cm: vehicle.height_cm,
    });
    setVehicleMessage("");
    setVehicleError("");
  };

  const cancelVehicleEdit = () => {
    setEditingVehicleId(null);
    setVehicleForm(emptyVehicleForm);
    setVehicleMessage("");
    setVehicleError("");
  };

  const markDefaultVehicle = async (vehicleId: string) => {
    setVehicleBusy(true);
    setVehicleError("");
    setVehicleMessage("");
    try {
      await setDefaultVehicle(vehicleId);
      setVehicles(await loadVehicles());
      setVehicleMessage("Actualizamos tu vehículo habitual.");
    } catch {
      setVehicleError("No pudimos cambiar el vehículo habitual.");
    } finally {
      setVehicleBusy(false);
    }
  };

  const removeVehicle = async (vehicleId: string) => {
    setVehicleBusy(true);
    setVehicleError("");
    setVehicleMessage("");
    try {
      await deleteVehicle(vehicleId);
      setVehicles(await loadVehicles());
      if (editingVehicleId === vehicleId) cancelVehicleEdit();
      setVehicleMessage("Eliminamos el vehículo de tu cuenta.");
    } catch {
      setVehicleError("No pudimos eliminar el vehículo. Probá de nuevo.");
    } finally {
      setVehicleBusy(false);
    }
  };

  const confirmRemoveVehicle = (vehicle: Vehicle) => {
    Alert.alert(
      "Eliminar vehículo",
      `¿Querés quitar ${vehicle.make} ${vehicle.model} (${vehicle.plate}) de tu cuenta?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => void removeVehicle(vehicle.id),
        },
      ],
    );
  };

  const linkEmail = async () => {
    setEmailError("");
    setEmailMessage("");
    if (!/^\S+@\S+\.\S+$/.test(pendingEmail.trim())) {
      setEmailError("Ingresá un email válido.");
      return;
    }
    if (emailPassword.length < 8) {
      setEmailError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (emailPassword !== emailPasswordConfirm) {
      setEmailError("Las contraseñas no coinciden.");
      return;
    }
    setEmailBusy(true);
    try {
      await requestEmailLink(pendingEmail.trim(), emailPassword);
      setSavedAccess({
        email: pendingEmail.trim().toLowerCase(),
        password: emailPassword,
        passwordConfirm: emailPasswordConfirm,
      });
      setEmailMessage(
        "Te enviamos un código para validar el email. En desarrollo, revisá Mailpit.",
      );
    } catch (error) {
      setEmailError(
        error instanceof Error
          ? `No pudimos vincular el email: ${error.message}`
          : "No pudimos vincular el email.",
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const verifyLinkEmail = async () => {
    setEmailError("");
    setEmailMessage("");
    if (!/^\d{6}$/.test(emailCode)) {
      setEmailError("Ingresá el código de 6 números.");
      return;
    }
    setEmailBusy(true);
    try {
      await verifyEmailCode(pendingEmail.trim(), emailCode, "email_change");
      setEmailMessage(
        "Email validado. Ya podés usarlo con tu contraseña para iniciar sesión.",
      );
      setEmailCode("");
    } catch (error) {
      setEmailError(
        error instanceof Error
          ? `No pudimos validar el email: ${error.message}`
          : "El código no es válido o venció.",
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const persistPaymentMethods = async (nextMethods: DemoPaymentMethod[]) => {
    if (!paymentMethodsKey) {
      throw new Error("Necesitás iniciar sesión para guardar este medio.");
    }
    await AsyncStorage.setItem(paymentMethodsKey, JSON.stringify(nextMethods));
    setPaymentMethods(nextMethods);
  };

  const saveDemoPaymentMethod = async () => {
    setPaymentError("");
    setPaymentMessage("");
    const cardNumber = paymentForm.number.replace(/\D/g, "");
    const securityCode = paymentForm.securityCode.replace(/\D/g, "");
    const [monthText, yearText] = paymentForm.expiration.split("/");
    const month = Number(monthText);
    const year = 2000 + Number(yearText);
    const currentDate = new Date();
    const expired =
      year < currentDate.getFullYear() ||
      (year === currentDate.getFullYear() &&
        month < currentDate.getMonth() + 1);

    if (paymentForm.alias.trim().length < 2) {
      setPaymentError("Poné un nombre para identificar esta tarjeta.");
      return;
    }
    if (paymentForm.cardholder.trim().length < 2) {
      setPaymentError("Completá el nombre del titular.");
      return;
    }
    if (cardNumber.length < 12 || cardNumber.length > 19) {
      setPaymentError("Revisá el número de tarjeta.");
      return;
    }
    if (
      !/^\d{2}\/\d{2}$/.test(paymentForm.expiration) ||
      month < 1 ||
      month > 12 ||
      expired
    ) {
      setPaymentError("Revisá la fecha de vencimiento de la tarjeta.");
      return;
    }
    if (securityCode.length < 3 || securityCode.length > 4) {
      setPaymentError(
        "Revisá el código de seguridad.",
      );
      return;
    }

    const method: DemoPaymentMethod = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      alias: paymentForm.alias.trim(),
      cardholder: paymentForm.cardholder.trim(),
      brand: getDemoCardBrand(cardNumber),
      lastFour: cardNumber.slice(-4),
      expirationMonth: month,
      expirationYear: year,
      isDefault: paymentMethods.length === 0,
    };

    setPaymentBusy(true);
    try {
      await persistPaymentMethods([...paymentMethods, method]);
      setPaymentForm(emptyDemoPaymentForm);
      setShowPaymentForm(false);
      setPaymentMessage("Tarjeta guardada.");
    } catch {
      setPaymentError("No pudimos guardar la tarjeta.");
    } finally {
      setPaymentBusy(false);
    }
  };

  const makeDefaultPaymentMethod = async (methodId: string) => {
    setPaymentError("");
    setPaymentMessage("");
    try {
      await persistPaymentMethods(
        paymentMethods.map((method) => ({
          ...method,
          isDefault: method.id === methodId,
        })),
      );
      setPaymentMessage("Actualizamos la tarjeta principal.");
    } catch {
      setPaymentError("No pudimos actualizar la tarjeta predeterminada.");
    }
  };

  const removeDemoPaymentMethod = (method: DemoPaymentMethod) => {
    Alert.alert(
      "Eliminar tarjeta",
      `¿Querés eliminar “${method.alias}”?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => {
            const remaining = paymentMethods.filter(
              (item) => item.id !== method.id,
            );
            const firstRemaining = remaining[0];
            if (method.isDefault && firstRemaining) {
              remaining[0] = { ...firstRemaining, isDefault: true };
            }
            void persistPaymentMethods(remaining)
              .then(() => setPaymentMessage("Eliminamos la tarjeta."))
              .catch(() =>
                setPaymentError("No pudimos eliminar la tarjeta."),
              );
          },
        },
      ],
    );
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel="Volver al menú"
        onPress={() => navigation.goBack()}
        style={({ pressed }) => [
          styles.backToMenu,
          darkMode && styles.backToMenuDark,
          pressed && styles.pressed,
        ]}
      >
        <AppIcon name="arrow-left" size={21} color={darkMode ? darkColors.accent : colors.primary} />
        <AppText color="primary" variant="caption">
          Volver
        </AppText>
      </AnimatedPressable>
      {hostAccountActive ? (
        <AccountExperienceTabs
          active={activeExperience}
          onChange={(experience) => {
            setActiveExperience(experience);
            if (experience === "host") navigation.navigate("HostAccount");
          }}
        />
      ) : null}
      <View style={styles.pageHeading}>
        <AppText color="primary" variant="overline">
          TU ESPACIO IZIPARK
        </AppText>
        <AppText variant="subtitle">Mi cuenta</AppText>
      </View>
      <View style={styles.brandRow}>
        <BrandMark />
        <View style={styles.brandCopy}>
          <AppText variant="label" style={styles.brandName}>
            IZIPARK
          </AppText>
          <AppText color="muted" variant="caption">
            Rosario, Santa Fe
          </AppText>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver saldo demo"
        onPress={() => navigation.navigate("Wallet")}
        style={({ pressed }) => [
          styles.walletSummary,
          darkMode && styles.walletSummaryDark,
          pressed && styles.quickPressed,
        ]}
      >
        <View style={[styles.walletIcon, darkMode && styles.walletIconDark]}>
          <AppIcon name="payment-card" size={17} color={darkMode ? darkColors.accent : colors.primary} />
        </View>
        <View style={styles.walletSummaryTop}>
          <AppText color="muted" variant="caption">SALDO · DEMO</AppText>
          <AppText variant="label" numberOfLines={1}>
            {loadingWallet ? "—" : formatArs(getDemoWalletBalance(wallet))}
          </AppText>
        </View>
        <AppIcon name="arrow-right" size={15} color={darkMode ? darkColors.textMuted : colors.textMuted} />
      </Pressable>

      <View style={styles.quickRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate("Movements")}
          style={({ pressed }) => [
            styles.quickCard,
            darkMode && styles.quickCardDark,
            pressed && styles.quickPressed,
          ]}
        >
          <View style={[styles.quickIcon, darkMode && styles.quickIconDark]}>
            <AppIcon name="list" size={19} color={colors.primary} />
          </View>
          <View style={styles.quickCopy}>
            <AppText variant="label">Movimientos</AppText>
            <AppText color="muted" variant="caption" numberOfLines={1}>
              Visitas y Copilot
            </AppText>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            hostAccountActive
              ? toggleSection("vehicles")
              : navigation.navigate("HostSetup")
          }
          style={({ pressed }) => [
            styles.quickCard,
            darkMode && styles.quickCardDark,
            pressed && styles.quickPressed,
          ]}
        >
          <View style={[styles.quickIcon, darkMode && styles.quickIconDark]}>
            <AppIcon name="garage" size={19} color={colors.primary} />
          </View>
          <View style={styles.quickCopy}>
            <AppText variant="label">
              {hostAccountActive ? "Mis vehículos" : "Publicar garage"}
            </AppText>
            <AppText color="muted" variant="caption" numberOfLines={1}>
              {hostAccountActive ? "Cuenta cliente" : "Sumate como anfitrión"}
            </AppText>
          </View>
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: preferencesExpanded }}
        accessibilityLabel={`${preferencesExpanded ? "Ocultar" : "Mostrar"} preferencias`}
        onPress={() => setPreferencesExpanded((expanded) => !expanded)}
        style={({ pressed }) => [styles.groupToggle, darkMode && styles.groupToggleDark, pressed && styles.quickPressed]}
      >
        <View style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}>
          <AppIcon name="info" size={17} color={darkMode ? darkColors.accent : colors.primary} />
        </View>
        <View style={styles.accountCopy}>
          <AppText variant="label">Preferencias</AppText>
          <AppText color="muted" variant="caption">Apariencia y voz</AppText>
        </View>
        <AppIcon name={preferencesExpanded ? "chevron-up" : "chevron-down"} size={19} color={darkMode ? darkColors.textMuted : colors.textMuted} />
      </Pressable>
      {preferencesExpanded ? <Entrance>
      <View style={styles.groupContents}>
      <Surface style={[styles.appearanceCard, darkMode && styles.accountCardDark]}>
        <View style={styles.appearanceCopy}>
          <View style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}>
            <AppIcon name="info" size={16} color={darkMode ? darkColors.accent : colors.primary} />
          </View>
          <View style={styles.accountCopy}>
            <AppText variant="label">Modo oscuro</AppText>
            <AppText color="muted" variant="caption">
              {darkMode ? "Activado" : "Desactivado"}
            </AppText>
          </View>
        </View>
        <Switch
          accessibilityLabel="Activar modo oscuro"
          onValueChange={setDarkMode}
          value={darkMode}
          trackColor={{
            false: colors.border,
            true: darkColors.primary,
          }}
          thumbColor="#FFFFFF"
        />
      </Surface>
      <Surface style={[styles.accountCard, darkMode && styles.accountCardDark]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: speechPreferencesExpanded }}
          accessibilityLabel={`${speechPreferencesExpanded ? "Ocultar" : "Mostrar"} opciones de voz de Copilot`}
          onPress={() =>
            setSpeechPreferencesExpanded((expanded) => !expanded)
          }
          style={({ pressed }) => [
            styles.speechVoiceHeading,
            pressed && styles.quickPressed,
          ]}
        >
          <View style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}>
            <AppIcon name="volume" size={19} color={colors.primary} />
          </View>
          <View style={styles.accountCopy}>
            <AppText variant="label">Voz de Copilot</AppText>
            <AppText color="muted" variant="caption">
              {speechVoiceLoading
                ? "Buscando voces del dispositivo…"
                : selectedSpeechVoiceIndex >= 0
                  ? `Voz ${selectedSpeechVoiceIndex + 1} · ${getSpanishVoiceLocaleLabel(spanishVoices[selectedSpeechVoiceIndex].language)}`
                  : "Elegí cómo querés escuchar las respuestas"}
            </AppText>
          </View>
          <AppIcon
            name={speechPreferencesExpanded ? "chevron-up" : "chevron-down"}
            size={20}
            color={colors.primary}
          />
        </Pressable>

        {speechPreferencesExpanded ? (
          <View style={styles.speechPreferencesBody}>
        {speechVoiceLoading ? (
          <AppText color="muted" variant="caption">
            Buscando voces en español del dispositivo…
          </AppText>
        ) : spanishVoices.length ? (
          <View style={styles.speechVoiceList}>
            {spanishVoices.map((voice, index) => {
              const selected = voice.identifier === selectedSpeechVoiceId;
              const previewing = voice.identifier === speechPreviewingVoiceId;
              return (
                <View
                  key={voice.identifier}
                  style={[
                    styles.speechVoiceOption,
                    darkMode && styles.speechVoiceOptionDark,
                    selected && styles.speechVoiceOptionSelected,
                    darkMode && selected && styles.speechVoiceOptionSelectedDark,
                  ]}
                >
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`Seleccionar Voz ${index + 1}, ${getSpanishVoiceLocaleLabel(voice.language)}`}
                    onPress={() => chooseSpeechVoice(voice)}
                    style={({ pressed }) => [
                      styles.speechVoiceSelect,
                      pressed && styles.quickPressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.speechVoiceNumber,
                        darkMode && styles.speechVoiceNumberDark,
                        selected && styles.speechVoiceNumberSelected,
                      ]}
                    >
                      <AppText
                        color={selected ? "onPrimary" : "muted"}
                        variant="caption"
                        style={styles.speechVoiceNumberText}
                      >
                        {index + 1}
                      </AppText>
                    </View>
                    <View style={styles.speechVoiceCopy}>
                      <AppText variant="label">Voz {index + 1}</AppText>
                      <AppText color="muted" variant="caption">
                        {getSpanishVoiceLocaleLabel(voice.language)}
                      </AppText>
                    </View>
                    {selected ? (
                      <AppIcon name="check" size={19} color={colors.primary} />
                    ) : null}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Probar Voz ${index + 1}`}
                    onPress={() => void previewSpeechVoice(voice)}
                    style={({ pressed }) => [
                      styles.speechVoicePreview,
                      darkMode && styles.speechVoicePreviewDark,
                      pressed && styles.quickPressed,
                    ]}
                  >
                    <AppIcon name="volume" size={16} color={colors.primary} />
                    <AppText color="primary" variant="caption">
                      {previewing ? "Sonando" : "Probar"}
                    </AppText>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.speechVoiceEmpty}>
            <AppText variant="label">No hay voces en español disponibles</AppText>
            <AppText color="muted" variant="caption">
              Activá o descargá una voz en Ajustes de Android → Texto a voz.
            </AppText>
          </View>
        )}

        <View style={styles.speechVoiceFooter}>
          <View style={styles.speechVoiceCopy}>
            <AppText variant="label">Respuestas breves</AppText>
            <AppText color="muted" variant="caption">
              Copilot prioriza respuestas cortas al hablar.
            </AppText>
          </View>
          <Switch
            accessibilityLabel="Usar respuestas de voz breves"
            onValueChange={toggleBriefVoiceReplies}
            value={briefVoiceReplies}
            trackColor={{
              false: colors.border,
              true: darkMode ? darkColors.primary : colors.primary,
            }}
            thumbColor="#FFFFFF"
          />
        </View>
        {speechVoiceError ? (
          <AppText color="muted" variant="caption">
            {speechVoiceError}
          </AppText>
        ) : null}
        <AppText color="muted" variant="caption">
          Las voces son del motor de Android y se procesan en este dispositivo.
        </AppText>
          </View>
        ) : null}
      </Surface>
      </View>
      </Entrance> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: profileGroupExpanded }}
        accessibilityLabel={`${profileGroupExpanded ? "Ocultar" : "Mostrar"} información del perfil`}
        onPress={() => setProfileGroupExpanded((expanded) => !expanded)}
        style={({ pressed }) => [styles.groupToggle, darkMode && styles.groupToggleDark, pressed && styles.quickPressed]}
      >
        <View style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}>
          <AppIcon name="user" size={17} color={darkMode ? darkColors.accent : colors.primary} />
        </View>
        <View style={styles.accountCopy}>
          <AppText variant="label">Mi perfil</AppText>
          <AppText color="muted" variant="caption">Datos, vehículos y cuenta</AppText>
        </View>
        <AppIcon name={profileGroupExpanded ? "chevron-up" : "chevron-down"} size={19} color={darkMode ? darkColors.textMuted : colors.textMuted} />
      </Pressable>
      {profileGroupExpanded ? <Entrance>
      <Surface style={[styles.profileCluster, darkMode && styles.profileClusterDark]}>
      <Surface style={[styles.accountCard, darkMode && styles.accountCardDark]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.profile }}
          onPress={() => toggleSection("profile")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View
              style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}
            >
              <AppIcon name="user" size={18} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="label">Tu perfil</AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                {[profile.first_name, profile.last_name]
                  .filter(Boolean)
                  .join(" ") || "Completá tus datos personales"}
              </AppText>
            </View>
            <AppText color="primary" variant="caption">
              {expandedSections.profile ? "Cerrar" : "Editar"}
            </AppText>
          </View>
        </Pressable>
        {expandedSections.profile ? (
          <View style={styles.accordionContent}>
            <AppText color="muted" variant="caption">
              Completalo ahora o más adelante. La fecha de nacimiento es
              opcional; tus vehículos se administran por separado.
            </AppText>
            <View style={styles.nameRow}>
              <View style={styles.nameField}>
                <TextField
                  disabled={loadingProfile || savingProfile}
                  label="Nombre"
                  onChangeText={(value) => {
                    setProfile({ ...profile, first_name: value });
                    setProfileName(value);
                  }}
                  placeholder="Tu nombre"
                  value={profile.first_name}
                />
              </View>
              <View style={styles.nameField}>
                <TextField
                  disabled={loadingProfile || savingProfile}
                  label="Apellido"
                  onChangeText={(value) =>
                    setProfile({ ...profile, last_name: value })
                  }
                  placeholder="Tu apellido"
                  value={profile.last_name}
                />
              </View>
            </View>
            <TextField
              disabled={loadingProfile || savingProfile}
              hint="Formato AAAA-MM-DD. Es opcional."
              keyboardType="number-pad"
              label="Fecha de nacimiento"
              maxLength={10}
              onChangeText={(value) =>
                setProfile({
                  ...profile,
                  birth_date: formatBirthDate(value),
                })
              }
              placeholder="1995-08-21"
              value={profile.birth_date}
            />
            <TextField
              disabled={loadingProfile || savingProfile}
              label="Localidad"
              onChangeText={(value) =>
                setProfile({ ...profile, locality: value })
              }
              placeholder="Rosario"
              value={profile.locality}
            />
            {hasProfileChanges || savingProfile ? (
              <Action
                accessibilityHint="Guarda tu nombre, apellido, fecha de nacimiento y localidad en tu cuenta."
                disabled={loadingProfile || savingProfile}
                label={
                  loadingProfile
                    ? "Cargando perfil…"
                    : savingProfile
                      ? "Guardando…"
                      : "Guardar datos"
                }
                onPress={() => void saveProfile()}
                style={styles.saveDataAction}
              />
            ) : null}
            {profileError ? (
              <View
                style={[styles.errorBanner, darkMode && styles.errorBannerDark]}
              >
                <AppText accessibilityRole="alert" style={styles.error}>
                  {profileError}
                </AppText>
              </View>
            ) : null}
            {profileMessage ? (
              <View
                style={[
                  styles.successBanner,
                  darkMode && styles.successBannerDark,
                ]}
              >
                <AppText
                  accessibilityLiveRegion="polite"
                  color="primary"
                  variant="caption"
                >
                  {profileMessage}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </Surface>

      <Surface style={[styles.accountCard, darkMode && styles.accountCardDark]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.vehicles }}
          onPress={() => toggleSection("vehicles")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View
              style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}
            >
              <AppIcon name="garage" size={19} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="label">Mis vehículos</AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                {loadingVehicles
                  ? "Cargando vehículos…"
                  : `${vehicles.length} ${vehicles.length === 1 ? "vehículo" : "vehículos"} guardados`}
              </AppText>
            </View>
            <AppText color="primary" variant="caption">
              {expandedSections.vehicles ? "Cerrar" : "Ver"}
            </AppText>
          </View>
        </Pressable>
        {expandedSections.vehicles ? (
          <View style={styles.accordionContent}>
            {loadingVehicles ? (
              <AppText color="muted">Cargando vehículos…</AppText>
            ) : vehicles.length ? (
              <View style={styles.vehicleList}>
                {vehicles.map((vehicle) => (
                  <View
                    key={vehicle.id}
                    style={[
                      styles.vehicleItem,
                      darkMode && styles.innerCardDark,
                    ]}
                  >
                    <View style={styles.vehicleSummary}>
                      <View
                        style={[
                          styles.vehicleIcon,
                          darkMode && styles.mutedPillDark,
                        ]}
                      >
                        <AppIcon
                          name="garage"
                          size={18}
                          color={colors.primary}
                        />
                      </View>
                      <View style={styles.vehicleDetails}>
                        <AppText variant="bodyStrong" numberOfLines={1}>
                          {vehicle.make} {vehicle.model}
                        </AppText>
                        <AppText color="muted" variant="label">
                          {vehicle.plate}
                        </AppText>
                      </View>
                      {vehicle.is_default ? (
                        <View
                          style={[
                            styles.defaultVehiclePill,
                            darkMode && styles.mutedPillDark,
                          ]}
                        >
                          <AppText color="primary" variant="caption">
                            HABITUAL
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.vehicleActions}>
                      {!vehicle.is_default ? (
                        <Action
                          disabled={vehicleBusy}
                          label="Hacer habitual"
                          onPress={() => void markDefaultVehicle(vehicle.id)}
                          style={styles.vehicleAction}
                          variant="secondary"
                        />
                      ) : null}
                      <Action
                        disabled={vehicleBusy}
                        label="Editar"
                        onPress={() => editVehicle(vehicle)}
                        style={styles.vehicleAction}
                        variant="secondary"
                      />
                      <Action
                        disabled={vehicleBusy}
                        label="Eliminar"
                        onPress={() => confirmRemoveVehicle(vehicle)}
                        style={styles.vehicleAction}
                        variant="secondary"
                      />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View
                style={[
                  styles.vehicleEmptyState,
                  darkMode && styles.innerCardDark,
                ]}
              >
                <AppText variant="label">
                  Todavía no agregaste un vehículo
                </AppText>
                <AppText color="muted" variant="caption">
                  Patente, marca y modelo te ayudan a identificarlo.
                </AppText>
              </View>
            )}

            <View style={styles.vehicleForm}>
              <AppText variant="label">
                {editingVehicleId ? "Editar vehículo" : "Agregar vehículo"}
              </AppText>
              <TextField
                autoCapitalize="characters"
                disabled={vehicleBusy || loadingVehicles}
                hint="Entre 5 y 12 letras o números."
                label="Patente"
                maxLength={12}
                onChangeText={(plate) =>
                  setVehicleForm((current) => ({ ...current, plate }))
                }
                placeholder="AA123BB"
                value={vehicleForm.plate}
              />
              <TextField
                autoCapitalize="words"
                disabled={vehicleBusy || loadingVehicles}
                label="Marca"
                maxLength={80}
                onChangeText={(make) =>
                  setVehicleForm((current) => ({ ...current, make }))
                }
                placeholder="Ej.: Toyota"
                value={vehicleForm.make}
              />
              <TextField
                autoCapitalize="words"
                disabled={vehicleBusy || loadingVehicles}
                label="Modelo"
                maxLength={80}
                onChangeText={(model) =>
                  setVehicleForm((current) => ({ ...current, model }))
                }
                placeholder="Ej.: Etios"
                value={vehicleForm.model}
              />
              <AppText color="muted" variant="caption">
                Medidas del vehículo en cm. Son datos declarados por vos y
                sirven como orientación; dejalas vacías si no las conocés.
              </AppText>
              <View style={styles.vehicleDimensionsRow}>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Largo"
                    keyboardType="number-pad"
                    placeholder="450"
                    value={
                      vehicleForm.length_cm === null
                        ? ""
                        : String(vehicleForm.length_cm)
                    }
                    onChangeText={(value) =>
                      setVehicleForm((current) => ({
                        ...current,
                        length_cm: value
                          ? Number(value.replace(/\D/g, "").slice(0, 4)) || null
                          : null,
                      }))
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Ancho"
                    keyboardType="number-pad"
                    placeholder="180"
                    value={
                      vehicleForm.width_cm === null
                        ? ""
                        : String(vehicleForm.width_cm)
                    }
                    onChangeText={(value) =>
                      setVehicleForm((current) => ({
                        ...current,
                        width_cm: value
                          ? Number(value.replace(/\D/g, "").slice(0, 4)) || null
                          : null,
                      }))
                    }
                  />
                </View>
              </View>
              <TextField
                label="Altura"
                keyboardType="number-pad"
                placeholder="160"
                value={
                  vehicleForm.height_cm === null
                    ? ""
                    : String(vehicleForm.height_cm)
                }
                onChangeText={(value) =>
                  setVehicleForm((current) => ({
                    ...current,
                    height_cm: value
                      ? Number(value.replace(/\D/g, "").slice(0, 4)) || null
                      : null,
                  }))
                }
              />
              <Action
                disabled={vehicleBusy || loadingVehicles}
                label={
                  vehicleBusy
                    ? "Guardando…"
                    : editingVehicleId
                      ? "Guardar cambios"
                      : "Agregar vehículo"
                }
                onPress={() => void saveVehicle()}
                style={styles.saveDataAction}
              />
              {editingVehicleId ? (
                <Action
                  disabled={vehicleBusy}
                  label="Cancelar edición"
                  onPress={cancelVehicleEdit}
                  variant="secondary"
                />
              ) : null}
            </View>
            {vehicleError ? (
              <View
                style={[styles.errorBanner, darkMode && styles.errorBannerDark]}
              >
                <AppText accessibilityRole="alert" style={styles.error}>
                  {vehicleError}
                </AppText>
              </View>
            ) : null}
            {vehicleMessage ? (
              <View
                style={[
                  styles.successBanner,
                  darkMode && styles.successBannerDark,
                ]}
              >
                <AppText
                  accessibilityLiveRegion="polite"
                  color="primary"
                  variant="caption"
                >
                  {vehicleMessage}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </Surface>

      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        PAGOS
      </AppText>
      <Surface style={[styles.accountCard, darkMode && styles.accountCardDark]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.payments }}
          onPress={() => toggleSection("payments")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View
              style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}
            >
              <AppIcon name="payment-card" size={20} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="label">Medios de pago</AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                {loadingPaymentMethods
                  ? "Cargando…"
                  : `${paymentMethods.length} guardadas · Demo`}
              </AppText>
            </View>
            <AppText color="primary" variant="caption">
              {expandedSections.payments ? "Cerrar" : "Ver"}
            </AppText>
          </View>
        </Pressable>
        {expandedSections.payments ? (
          <View style={styles.accordionContent}>
            {loadingPaymentMethods ? (
              <AppText color="muted">Cargando…</AppText>
            ) : paymentMethods.length ? (
              <View style={styles.paymentList}>
                {paymentMethods.map((method) => (
                  <View
                    key={method.id}
                    style={[
                      styles.paymentMethod,
                      darkMode && styles.innerCardDark,
                    ]}
                  >
                    <View style={styles.paymentMethodSummary}>
                      <View style={[styles.paymentCardMark, darkMode && styles.paymentCardMarkDark]}>
                        <View style={[styles.paymentCardStripe, darkMode && styles.paymentCardStripeDark]} />
                        <View style={[styles.paymentCardChip, darkMode && styles.paymentCardChipDark]} />
                      </View>
                      <View style={styles.paymentDetails}>
                        <AppText variant="bodyStrong" numberOfLines={1}>
                          {method.alias}
                        </AppText>
                        <AppText color="muted" variant="label">
                          {method.brand} ···· {method.lastFour}
                        </AppText>
                      </View>
                      {method.isDefault ? (
                        <View
                          style={[
                            styles.defaultVehiclePill,
                            darkMode && styles.mutedPillDark,
                          ]}
                        >
                          <AppText color="primary" variant="caption">
                            PRINCIPAL
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.vehicleActions}>
                      {!method.isDefault ? (
                        <Action
                          disabled={paymentBusy}
                          label="Usar por defecto"
                          onPress={() =>
                            void makeDefaultPaymentMethod(method.id)
                          }
                          style={styles.vehicleAction}
                          variant="secondary"
                        />
                      ) : null}
                      <Action
                        disabled={paymentBusy}
                        label="Eliminar"
                        onPress={() => removeDemoPaymentMethod(method)}
                        style={styles.vehicleAction}
                        variant="secondary"
                      />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View
                style={[
                  styles.vehicleEmptyState,
                  darkMode && styles.innerCardDark,
                ]}
              >
                <AppText variant="label">
                  Sin medios de pago guardados
                </AppText>
              </View>
            )}

            {showPaymentForm ? (
              <View style={styles.paymentForm}>
                <View style={styles.paymentFormTitle}>
                  <AppIcon name="payment-card" size={18} color={darkMode ? darkColors.accent : colors.primary} />
                  <AppText variant="label">Nueva tarjeta</AppText>
                </View>
                <TextField
                  autoCapitalize="words"
                  disabled={paymentBusy}
                  label="Nombre"
                  maxLength={32}
                  onChangeText={(alias) =>
                    setPaymentForm((current) => ({ ...current, alias }))
                  }
                  placeholder="Ej.: Personal, Viajes"
                  value={paymentForm.alias}
                />
                <TextField
                  autoCapitalize="words"
                  disabled={paymentBusy}
                  label="Titular"
                  maxLength={80}
                  onChangeText={(cardholder) =>
                    setPaymentForm((current) => ({ ...current, cardholder }))
                  }
                  placeholder="Como aparece en la tarjeta"
                  value={paymentForm.cardholder}
                />
                <TextField
                  autoCapitalize="none"
                  disabled={paymentBusy}
                  keyboardType="number-pad"
                  label="Número"
                  maxLength={23}
                  onChangeText={(number) =>
                    setPaymentForm((current) => ({
                      ...current,
                      number: formatCardNumber(number),
                    }))
                  }
                  placeholder="0000 0000 0000 0000"
                  value={paymentForm.number}
                />
                <View style={styles.paymentFormRow}>
                  <View style={styles.paymentFormHalf}>
                    <TextField
                      disabled={paymentBusy}
                      hint="MM/AA"
                      keyboardType="number-pad"
                      label="Vencimiento"
                      maxLength={5}
                      onChangeText={(expiration) =>
                        setPaymentForm((current) => ({
                          ...current,
                          expiration: formatCardExpirationInput(expiration),
                        }))
                      }
                      placeholder="MM/AA"
                      value={paymentForm.expiration}
                    />
                  </View>
                  <View style={styles.paymentFormHalf}>
                    <TextField
                      disabled={paymentBusy}
                      keyboardType="number-pad"
                      label="Código de seguridad"
                      maxLength={4}
                      onChangeText={(securityCode) =>
                        setPaymentForm((current) => ({
                          ...current,
                          securityCode: securityCode
                            .replace(/\D/g, "")
                            .slice(0, 4),
                        }))
                      }
                      placeholder="CVV"
                      secureTextEntry
                      value={paymentForm.securityCode}
                    />
                  </View>
                </View>
                {paymentError ? (
                  <View
                    style={[
                      styles.errorBanner,
                      darkMode && styles.errorBannerDark,
                    ]}
                  >
                    <AppText accessibilityRole="alert" style={styles.error}>
                      {paymentError}
                    </AppText>
                  </View>
                ) : null}
                <Action
                  disabled={paymentBusy}
                  label={
                    paymentBusy ? "Guardando…" : "Guardar tarjeta"
                  }
                  onPress={() => void saveDemoPaymentMethod()}
                  style={styles.saveDataAction}
                />
                <Action
                  disabled={paymentBusy}
                  label="Cancelar"
                  onPress={() => {
                    setPaymentForm(emptyDemoPaymentForm);
                    setPaymentError("");
                    setShowPaymentForm(false);
                  }}
                  variant="secondary"
                />
              </View>
            ) : (
              <Action
                label="Agregar tarjeta"
                onPress={() => {
                  setPaymentError("");
                  setPaymentMessage("");
                  setShowPaymentForm(true);
                }}
              />
            )}

            {paymentError && !showPaymentForm ? (
              <View
                style={[styles.errorBanner, darkMode && styles.errorBannerDark]}
              >
                <AppText accessibilityRole="alert" style={styles.error}>
                  {paymentError}
                </AppText>
              </View>
            ) : null}
            {paymentMessage ? (
              <View
                style={[
                  styles.successBanner,
                  darkMode && styles.successBannerDark,
                ]}
              >
                <AppText
                  accessibilityLiveRegion="polite"
                  color="primary"
                  variant="caption"
                >
                  {paymentMessage}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </Surface>

      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        CUENTA Y SEGURIDAD
      </AppText>
      <Surface style={[styles.accountCard, darkMode && styles.accountCardDark]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.access }}
          onPress={() => toggleSection("access")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View
              style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}
            >
              <AppIcon name="user" size={18} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="label">Acceso a tu cuenta</AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                Podés usar el teléfono o un email validado.
              </AppText>
            </View>
            <AppText color="primary" variant="caption">
              {expandedSections.access ? "Cerrar" : "Ver"}
            </AppText>
          </View>
        </Pressable>
        {expandedSections.access ? (
          <View style={styles.accordionContent}>
            <View style={styles.infoRow}>
              <AppText color="muted" variant="caption">
                Teléfono
              </AppText>
              <AppText variant="label">{maskPhone(phone)}</AppText>
            </View>
            <View style={styles.infoRow}>
              <AppText color="muted" variant="caption">
                Email
              </AppText>
              <AppText variant="label">
                {emailVerified
                  ? email
                  : email
                    ? `${email} · pendiente de validar`
                    : "Todavía no vinculado"}
              </AppText>
            </View>
            {!emailVerified ? (
              <>
                <TextField
                  autoCapitalize="none"
                  autoComplete="email"
                  disabled={emailBusy}
                  keyboardType="email-address"
                  label={email ? "Email para validar" : "Agregá un email"}
                  onChangeText={setPendingEmail}
                  placeholder="nombre@correo.com"
                  textContentType="emailAddress"
                  value={pendingEmail}
                />
                <TextField
                  autoCapitalize="none"
                  disabled={emailBusy}
                  label="Contraseña para el acceso por email"
                  onChangeText={setEmailPassword}
                  placeholder="Al menos 8 caracteres"
                  secureTextEntry
                  textContentType="newPassword"
                  value={emailPassword}
                />
                <TextField
                  autoCapitalize="none"
                  disabled={emailBusy}
                  label="Repetí la contraseña"
                  onChangeText={setEmailPasswordConfirm}
                  placeholder="Volvé a ingresarla"
                  secureTextEntry
                  textContentType="newPassword"
                  value={emailPasswordConfirm}
                />
                {hasAccessChanges || emailBusy ? (
                  <Action
                    disabled={emailBusy}
                    label={emailBusy ? "Guardando…" : "Guardar datos"}
                    onPress={() => void linkEmail()}
                    style={styles.saveDataAction}
                  />
                ) : null}
                {emailMessage.includes("Te enviamos") ? (
                  <>
                    <TextField
                      autoComplete="one-time-code"
                      disabled={emailBusy}
                      hint="En desarrollo, consultá el código en Mailpit."
                      keyboardType="number-pad"
                      label="Código recibido"
                      maxLength={6}
                      onChangeText={(value) =>
                        setEmailCode(value.replace(/\D/g, ""))
                      }
                      placeholder="000000"
                      textContentType="oneTimeCode"
                      value={emailCode}
                    />
                    <Action
                      disabled={emailBusy}
                      label={emailBusy ? "Validando…" : "Validar email"}
                      onPress={() => void verifyLinkEmail()}
                    />
                  </>
                ) : null}
              </>
            ) : (
              <AppText color="primary" variant="caption">
                Email verificado: podés iniciar sesión con email y contraseña.
              </AppText>
            )}
            {emailError ? (
              <View
                style={[styles.errorBanner, darkMode && styles.errorBannerDark]}
              >
                <AppText accessibilityRole="alert" style={styles.error}>
                  {emailError}
                </AppText>
              </View>
            ) : null}
            {emailMessage ? (
              <View
                style={[
                  styles.successBanner,
                  darkMode && styles.successBannerDark,
                ]}
              >
                <AppText
                  accessibilityLiveRegion="polite"
                  color="primary"
                  variant="caption"
                >
                  {emailMessage}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </Surface>
      <Surface style={[styles.accountCard, darkMode && styles.accountCardDark]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.lifecycle }}
          onPress={() => toggleSection("lifecycle")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View
              style={[styles.verifiedIcon, darkMode && styles.mutedPillDark]}
            >
              <AppIcon name="user" size={18} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="label">Acceso y baja de cuenta</AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                Solicitudes y control de acceso
              </AppText>
            </View>
            <AppText color="primary" variant="caption">
              {expandedSections.lifecycle ? "Cerrar" : "Ver"}
            </AppText>
          </View>
        </Pressable>
        {expandedSections.lifecycle ? (
          <View style={styles.accordionContent}>
            <AppText color="muted" variant="caption">
              Son opciones distintas. La solicitud de baja queda registrada para
              revisión y no borra tus datos automáticamente.
            </AppText>
            {accountDeletionRequest ? (
              <View
                style={[
                  styles.accountRequestStatus,
                  darkMode && styles.mutedPillDark,
                ]}
              >
                <AppText variant="label">Solicitud de baja registrada</AppText>
                <AppText color="muted" variant="caption">
                  Estado:{" "}
                  {accountDeletionRequest.status === "requested"
                    ? "Pendiente de revisión"
                    : accountDeletionRequest.status}
                </AppText>
                <AppText color="muted" variant="caption">
                  {new Date(
                    accountDeletionRequest.created_at,
                  ).toLocaleDateString("es-AR")}
                </AppText>
              </View>
            ) : (
              <Action
                disabled={accountActionBusy}
                label={accountActionBusy ? "Procesando…" : "Solicitar la baja"}
                onPress={confirmAccountDeletionRequest}
                variant="secondary"
              />
            )}
            <AppText color="muted" variant="caption">
              También podés suspender los próximos inicios de sesión. Esto
              cierra la sesión de este dispositivo y conserva la cuenta.
            </AppText>
            <Action
              disabled={accountActionBusy}
              label="Suspender nuevos accesos"
              onPress={confirmSuspendNewAccess}
              variant="secondary"
            />
            {accountActionError ? (
              <View
                style={[styles.errorBanner, darkMode && styles.errorBannerDark]}
              >
                <AppText accessibilityRole="alert" style={styles.error}>
                  {accountActionError}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </Surface>

      </Surface>
      </Entrance> : null}

      <Action
        label="Cerrar sesión"
        onPress={() => void handleSignOut()}
        variant="secondary"
        style={styles.signOutAction}
      />

      <View style={styles.footer}>
        <AppText color="muted" variant="caption" style={styles.footerText}>
          BUSCÁ · COMPARÁ · ELEGÍ TU DESTINO
        </AppText>
      </View>
    </Screen>
  );
}

function maskPhone(phone: string) {
  if (phone.length < 6) return "Teléfono verificado";
  return `${phone.slice(0, 4)}••••${phone.slice(-3)}`;
}

function formatArs(value: number) {
  return value.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  });
}

function normalizePlate(plate: string) {
  return plate.trim().toUpperCase().replace(/[\s-]/g, "");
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

function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 19);
  return digits.match(/.{1,4}/g)?.join(" ") ?? "";
}

function formatCardExpirationInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2
    ? `${digits.slice(0, 2)}/${digits.slice(2)}`
    : digits;
}

function getDemoCardBrand(number: string) {
  if (number.startsWith("4")) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(number)) return "Mastercard";
  if (/^3[47]/.test(number)) return "American Express";
  return "Otra";
}

function areProfilesEqual(left: UserProfile, right: UserProfile) {
  return (
    left.first_name === right.first_name &&
    left.last_name === right.last_name &&
    left.birth_date === right.birth_date &&
    left.locality === right.locality &&
    left.car_model === right.car_model
  );
}

function formatBirthDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  backToMenu: {
    alignSelf: "flex-start",
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  backToMenuDark: {
    borderColor: darkColors.accent,
    backgroundColor: darkColors.surface,
  },
  pressed: { opacity: 0.78 },
  pageHeading: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  profileCluster: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.xl,
    backgroundColor: colors.surfaceMuted,
  },
  profileClusterDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.backgroundBlock,
  },
  groupToggle: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.resultCard,
  },
  groupToggleDark: {
    borderColor: darkColors.resultCardBorder,
    backgroundColor: darkColors.resultCard,
  },
  groupContents: { gap: spacing.sm },
  appearanceCard: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
  },
  appearanceCopy: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  speechVoiceHeading: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  speechPreferencesBody: { gap: spacing.sm, paddingTop: spacing.xs },
  speechVoiceList: { gap: spacing.sm },
  speechVoiceOption: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  speechVoiceOptionDark: {
    backgroundColor: darkColors.surface,
    borderColor: darkColors.border,
  },
  speechVoiceOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  speechVoiceOptionSelectedDark: {
    borderColor: darkColors.primary,
    backgroundColor: darkColors.primaryMuted,
  },
  speechVoiceSelect: {
    flex: 1,
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  speechVoiceNumber: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  speechVoiceNumberDark: { backgroundColor: darkColors.surfaceMuted },
  speechVoiceNumberSelected: { backgroundColor: colors.primary },
  speechVoiceNumberText: { fontWeight: "800" },
  speechVoiceCopy: { flex: 1, minWidth: 0, gap: 2 },
  speechVoicePreview: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginRight: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  speechVoicePreviewDark: { backgroundColor: darkColors.primaryMuted },
  speechVoiceEmpty: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  speechVoiceFooter: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  mutedPillDark: { backgroundColor: darkColors.primaryMuted },
  innerCardDark: {
    backgroundColor: darkColors.surface,
    borderColor: darkColors.border,
  },
  successBannerDark: {
    backgroundColor: darkColors.infoSurface,
    borderColor: darkColors.infoBorder,
  },
  errorBannerDark: {
    backgroundColor: "#402522",
    borderColor: "#74433B",
  },
  walletSummary: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  walletSummaryDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  walletSummaryTop: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  walletIcon: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  walletIconDark: { backgroundColor: darkColors.primaryMuted },
  quickRow: { flexDirection: "row", gap: spacing.sm },
  quickCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.resultCard,
  },
  quickCardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  quickIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  quickIconDark: { backgroundColor: darkColors.primaryMuted },
  quickCopy: { flex: 1, minWidth: 0, gap: 2 },
  quickPressed: { opacity: 0.82 },
  groupHeading: {
    marginTop: spacing.sm,
    fontWeight: "700",
    letterSpacing: 1,
  },
  accordionHeader: { minHeight: 50, justifyContent: "center" },
  accordionContent: { gap: spacing.sm, paddingTop: spacing.sm },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  brandCopy: { gap: 2 },
  brandName: { letterSpacing: 1.5 },
  modePill: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginLeft: "auto",
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  modeDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
  },
  hero: {
    overflow: "hidden",
    gap: spacing.md,
    padding: spacing.md,
    borderColor: colors.primaryPressed,
    borderRadius: 22,
    backgroundColor: colors.primaryPressed,
  },
  accountCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  accountCardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  vehicleList: { gap: spacing.sm },
  vehicleItem: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  vehicleSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  vehicleIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  vehicleDetails: { flex: 1, minWidth: 0, gap: 2 },
  defaultVehiclePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  vehicleActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  vehicleAction: {
    flex: 1,
    minWidth: 106,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
  },
  vehicleEmptyState: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  vehicleForm: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  vehicleDimensionsRow: { flexDirection: "row", gap: spacing.md },
  paymentMethod: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  paymentMethodSummary: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  paymentList: { gap: spacing.md },
  paymentForm: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  paymentFormTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  paymentFormRow: { flexDirection: "row", gap: spacing.md },
  paymentFormHalf: { flex: 1, minWidth: 0 },
  paymentCardMark: {
    width: 48,
    height: 36,
    justifyContent: "space-between",
    padding: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryPressed,
  },
  paymentCardMarkDark: { backgroundColor: darkColors.primaryMuted },
  paymentCardStripe: {
    height: 5,
    marginHorizontal: -6,
    backgroundColor: colors.accentMuted,
  },
  paymentCardStripeDark: { backgroundColor: darkColors.textMuted },
  paymentCardChip: {
    width: 11,
    height: 8,
    borderRadius: 2,
    backgroundColor: colors.accentMuted,
  },
  paymentCardChipDark: { backgroundColor: darkColors.accent },
  paymentDetails: { flex: 1, minWidth: 0, gap: 2 },
  demoPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  verifiedIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  accountCopy: { flex: 1, gap: 2 },
  accountRequestStatus: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  infoRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  signOutAction: { minHeight: 48, backgroundColor: colors.secondarySurface },
  saveDataAction: {
    borderWidth: 2,
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  nameRow: { flexDirection: "row", gap: spacing.md },
  nameField: { flex: 1 },
  successBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.md,
    backgroundColor: colors.infoSurface,
  },
  errorBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: "#DBA7A0",
    borderRadius: radii.md,
    backgroundColor: "#FCEDEA",
  },
  error: { color: "#8E2D25" },
  footer: { alignItems: "center" },
  footerText: { letterSpacing: 1.1 },
});
