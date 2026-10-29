import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import type { AccountDeletionRequest, UserProfile } from "../auth/AuthProvider";
import type { Vehicle, VehicleInput } from "../auth/AuthProvider";
import {
  Action,
  AppIcon,
  AppText,
  BrandMark,
  PaymentCardPreview,
  Screen,
  Surface,
  TextField,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { useAppExperience } from "./AppExperience";
import type { RootStackScreenProps } from "./types";
import { WhereToCard } from "./WhereToCard";

const emptyProfile: UserProfile = {
  first_name: "",
  last_name: "",
  birth_date: "",
  locality: "",
  car_model: "",
};

const emptyVehicleForm: VehicleInput = { plate: "", make: "", model: "" };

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
  const { setProfileName, setDestinationChosen } = useAppExperience();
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
  const [paymentCardSide, setPaymentCardSide] = useState<"front" | "back">(
    "front",
  );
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
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [accountActionError, setAccountActionError] = useState("");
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
          setPaymentError("No pudimos cargar tus tarjetas de demostración.");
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

  const showMercadoPagoComingSoon = () => {
    Alert.alert(
      "Mercado Pago · Próximamente",
      "La conexión para guardar y usar medios de pago de Mercado Pago todavía no está disponible.",
      [{ text: "Entendido" }],
    );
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
      setPaymentError("Ingresá un número de prueba de entre 12 y 19 dígitos.");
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
        "El código de seguridad de prueba debe tener 3 o 4 dígitos.",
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
      setPaymentCardSide("front");
      setShowPaymentForm(false);
      setPaymentMessage(
        "Guardamos los datos visibles de esta tarjeta ficticia en este dispositivo. El número y el código de seguridad se descartaron.",
      );
    } catch {
      setPaymentError("No pudimos guardar la tarjeta de demostración.");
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
      setPaymentMessage("Actualizamos tu tarjeta predeterminada de prueba.");
    } catch {
      setPaymentError("No pudimos actualizar la tarjeta predeterminada.");
    }
  };

  const removeDemoPaymentMethod = (method: DemoPaymentMethod) => {
    Alert.alert(
      "Eliminar tarjeta de prueba",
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
              .then(() => setPaymentMessage("Eliminamos la tarjeta de prueba."))
              .catch(() =>
                setPaymentError("No pudimos eliminar la tarjeta de prueba."),
              );
          },
        },
      ],
    );
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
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
        <View style={styles.modePill}>
          <View style={styles.modeDot} />
          <AppText color="primary" variant="caption">
            MI CUENTA
          </AppText>
        </View>
      </View>

      <WhereToCard />

      <Surface style={styles.hostEntry}>
        <View style={styles.accountCopy}>
          <AppText variant="label">¿Tenés una cochera?</AppText>
          <AppText color="muted" variant="caption">
            Administrá tu garage desde el espacio de anfitrión.
          </AppText>
        </View>
        <Action
          label="Publicar mi cochera"
          onPress={() => navigation.navigate("HostHome")}
          variant="secondary"
        />
      </Surface>

      <Surface style={styles.accountOverview}>
        <View style={styles.overviewAvatar}>
          <AppIcon name="user" size={28} color={colors.primary} />
        </View>
        <View style={styles.overviewCopy}>
          <AppText variant="title">
            {[profile.first_name, profile.last_name]
              .filter(Boolean)
              .join(" ") || "Tu cuenta Izipark"}
          </AppText>
          <AppText color="muted" variant="caption">
            {emailVerified ? email : maskPhone(phone)}
          </AppText>
        </View>
      </Surface>

      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        TU INFORMACIÓN
      </AppText>
      <Surface style={styles.accountCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.profile }}
          onPress={() => toggleSection("profile")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View style={styles.verifiedIcon}>
              <AppIcon name="user" size={18} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="title">Tu perfil</AppText>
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
              <View style={styles.errorBanner}>
                <AppText accessibilityRole="alert" style={styles.error}>
                  {profileError}
                </AppText>
              </View>
            ) : null}
            {profileMessage ? (
              <View style={styles.successBanner}>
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

      <Surface style={styles.accountCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.vehicles }}
          onPress={() => toggleSection("vehicles")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View style={styles.verifiedIcon}>
              <AppIcon name="garage" size={19} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="title">Mis vehículos</AppText>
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
                  <View key={vehicle.id} style={styles.vehicleItem}>
                    <View style={styles.vehicleSummary}>
                      <View style={styles.vehicleIcon}>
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
                        <View style={styles.defaultVehiclePill}>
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
              <View style={styles.vehicleEmptyState}>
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
              <View style={styles.errorBanner}>
                <AppText accessibilityRole="alert" style={styles.error}>
                  {vehicleError}
                </AppText>
              </View>
            ) : null}
            {vehicleMessage ? (
              <View style={styles.successBanner}>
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
      <Surface style={styles.accountCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.payments }}
          onPress={() => toggleSection("payments")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View style={styles.verifiedIcon}>
              <AppIcon name="payment-card" size={20} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="title">Medios de pago</AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                {loadingPaymentMethods
                  ? "Cargando tarjetas…"
                  : `${paymentMethods.length} ${paymentMethods.length === 1 ? "tarjeta" : "tarjetas"} guardadas`}
              </AppText>
            </View>
            <AppText color="primary" variant="caption">
              {expandedSections.payments ? "Cerrar" : "Ver"}
            </AppText>
          </View>
        </Pressable>
        {expandedSections.payments ? (
          <View style={styles.accordionContent}>
            <View style={styles.paymentNotice}>
              <AppText color="primary" variant="label">
                Modo demostración: no ingreses datos de una tarjeta real.
              </AppText>
              <AppText color="muted" variant="caption">
                El número y el código de seguridad se usan solo para validar
                este formulario y se descartan al guardar. Solo queda una ficha
                ficticia en este dispositivo; no se procesan pagos.
              </AppText>
            </View>

            {loadingPaymentMethods ? (
              <AppText color="muted">Cargando tarjetas de prueba…</AppText>
            ) : paymentMethods.length ? (
              <View style={styles.paymentList}>
                {paymentMethods.map((method) => (
                  <View key={method.id} style={styles.paymentMethod}>
                    <View style={styles.paymentMethodSummary}>
                      <View style={styles.paymentCardMark}>
                        <View style={styles.paymentCardStripe} />
                        <View style={styles.paymentCardChip} />
                      </View>
                      <View style={styles.paymentDetails}>
                        <AppText variant="bodyStrong" numberOfLines={1}>
                          {method.alias}
                        </AppText>
                        <AppText color="muted" variant="label">
                          {method.brand} ···· {method.lastFour}
                        </AppText>
                        <AppText
                          color="muted"
                          variant="caption"
                          numberOfLines={1}
                        >
                          {method.cardholder} · Vence{" "}
                          {formatCardExpiration(method)}
                        </AppText>
                      </View>
                      {method.isDefault ? (
                        <View style={styles.defaultVehiclePill}>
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
              <View style={styles.vehicleEmptyState}>
                <AppText variant="label">
                  Todavía no agregaste una tarjeta de prueba
                </AppText>
                <AppText color="muted" variant="caption">
                  Podés guardar varias y elegir una como principal para futuras
                  pruebas de checkout.
                </AppText>
              </View>
            )}

            {showPaymentForm ? (
              <View style={styles.paymentForm}>
                <AppText variant="bodyStrong">
                  Agregar tarjeta de prueba
                </AppText>
                <PaymentCardPreview
                  alias={paymentForm.alias}
                  brand={getDemoCardBrand(
                    paymentForm.number.replace(/\D/g, ""),
                  )}
                  cardholder={paymentForm.cardholder}
                  number={paymentForm.number}
                  expiration={paymentForm.expiration}
                  securityCode={paymentForm.securityCode}
                  side={paymentCardSide}
                />
                <TextField
                  autoCapitalize="words"
                  disabled={paymentBusy}
                  label="Nombre para identificarla"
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
                  label="Nombre del titular"
                  maxLength={80}
                  onChangeText={(cardholder) =>
                    setPaymentForm((current) => ({ ...current, cardholder }))
                  }
                  onFocus={() => setPaymentCardSide("front")}
                  placeholder="Como aparece en la tarjeta"
                  value={paymentForm.cardholder}
                />
                <TextField
                  autoCapitalize="none"
                  disabled={paymentBusy}
                  hint="Solo datos ficticios; se conserva únicamente la terminación."
                  keyboardType="number-pad"
                  label="Número de tarjeta de prueba"
                  maxLength={23}
                  onChangeText={(number) =>
                    setPaymentForm((current) => ({
                      ...current,
                      number: formatCardNumber(number),
                    }))
                  }
                  onFocus={() => setPaymentCardSide("front")}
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
                      onFocus={() => setPaymentCardSide("front")}
                      placeholder="MM/AA"
                      value={paymentForm.expiration}
                    />
                  </View>
                  <View style={styles.paymentFormHalf}>
                    <TextField
                      disabled={paymentBusy}
                      hint="No se guarda."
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
                      onFocus={() => setPaymentCardSide("back")}
                      placeholder="CVV"
                      secureTextEntry
                      value={paymentForm.securityCode}
                    />
                  </View>
                </View>
                {paymentError ? (
                  <View style={styles.errorBanner}>
                    <AppText accessibilityRole="alert" style={styles.error}>
                      {paymentError}
                    </AppText>
                  </View>
                ) : null}
                <Action
                  disabled={paymentBusy}
                  label={
                    paymentBusy ? "Guardando…" : "Guardar tarjeta de prueba"
                  }
                  onPress={() => void saveDemoPaymentMethod()}
                  style={styles.saveDataAction}
                />
                <Action
                  disabled={paymentBusy}
                  label="Cancelar"
                  onPress={() => {
                    setPaymentForm(emptyDemoPaymentForm);
                    setPaymentCardSide("front");
                    setPaymentError("");
                    setShowPaymentForm(false);
                  }}
                  variant="secondary"
                />
              </View>
            ) : (
              <Action
                label="Agregar tarjeta de prueba"
                onPress={() => {
                  setPaymentError("");
                  setPaymentMessage("");
                  setPaymentCardSide("front");
                  setShowPaymentForm(true);
                }}
              />
            )}

            <Action
              label="Mercado Pago · Próximamente"
              onPress={showMercadoPagoComingSoon}
              variant="secondary"
            />

            {paymentError && !showPaymentForm ? (
              <View style={styles.errorBanner}>
                <AppText accessibilityRole="alert" style={styles.error}>
                  {paymentError}
                </AppText>
              </View>
            ) : null}
            {paymentMessage ? (
              <View style={styles.successBanner}>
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
      <Surface style={styles.accountCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.access }}
          onPress={() => toggleSection("access")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View style={styles.verifiedIcon}>
              <AppIcon name="user" size={18} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="title">Acceso a tu cuenta</AppText>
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
              <View style={styles.errorBanner}>
                <AppText accessibilityRole="alert" style={styles.error}>
                  {emailError}
                </AppText>
              </View>
            ) : null}
            {emailMessage ? (
              <View style={styles.successBanner}>
                <AppText
                  accessibilityLiveRegion="polite"
                  color="primary"
                  variant="caption"
                >
                  {emailMessage}
                </AppText>
              </View>
            ) : null}
            <Action
              label="Cerrar sesión"
              onPress={() => void handleSignOut()}
              variant="secondary"
              style={styles.signOutAction}
            />
          </View>
        ) : null}
      </Surface>
      <Surface style={styles.accountCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: expandedSections.lifecycle }}
          onPress={() => toggleSection("lifecycle")}
          style={styles.accordionHeader}
        >
          <View style={styles.sectionHeading}>
            <View style={styles.verifiedIcon}>
              <AppIcon name="user" size={18} color={colors.primary} />
            </View>
            <View style={styles.accountCopy}>
              <AppText variant="title">Acceso y baja de cuenta</AppText>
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
              <View style={styles.accountRequestStatus}>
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
              <View style={styles.errorBanner}>
                <AppText accessibilityRole="alert" style={styles.error}>
                  {accountActionError}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
      </Surface>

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
  return "Tarjeta de prueba";
}

function formatCardExpiration(method: DemoPaymentMethod) {
  return `${String(method.expirationMonth).padStart(2, "0")}/${String(method.expirationYear).slice(-2)}`;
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
    gap: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  accountOverview: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.lg,
    backgroundColor: colors.resultCard,
  },
  hostEntry: { gap: spacing.md, backgroundColor: colors.resultCard },
  overviewAvatar: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  overviewCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  groupHeading: {
    marginTop: spacing.sm,
    fontWeight: "700",
    letterSpacing: 1,
  },
  accordionHeader: { minHeight: 56, justifyContent: "center" },
  accordionContent: { gap: spacing.md, paddingTop: spacing.md },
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
    gap: spacing.xl,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 28,
    backgroundColor: colors.primaryPressed,
  },
  accountCard: { gap: spacing.lg, backgroundColor: colors.resultCard },
  vehicleList: { gap: spacing.md },
  vehicleItem: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  vehicleSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  vehicleIcon: {
    width: 40,
    height: 40,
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
    gap: spacing.sm,
  },
  vehicleAction: {
    flex: 1,
    minWidth: 106,
    minHeight: 44,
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
  paymentCardStripe: {
    height: 5,
    marginHorizontal: -6,
    backgroundColor: colors.accentMuted,
  },
  paymentCardChip: {
    width: 11,
    height: 8,
    borderRadius: 2,
    backgroundColor: colors.accentMuted,
  },
  paymentDetails: { flex: 1, minWidth: 0, gap: 2 },
  demoPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  paymentNotice: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.infoBorder,
    borderRadius: radii.md,
    backgroundColor: colors.infoSurface,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  verifiedIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  accountCopy: { flex: 1, gap: spacing.xs },
  accountRequestStatus: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  infoRow: {
    minHeight: 42,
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
