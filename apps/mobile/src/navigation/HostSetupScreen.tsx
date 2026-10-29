import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppText,
  BrandMark,
  Screen,
  Surface,
  TextField,
} from "../components";
import { destinations } from "../home/fixtures";
import { colors, spacing } from "../theme";
import type { DemoHostSpot } from "./demoHostSpots";
import { loadDemoHostSpots, saveDemoHostSpots } from "./demoHostSpots";
import type { RootStackScreenProps } from "./types";
import { WhereToCard } from "./WhereToCard";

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
> & {
  destinationDistanceMeters: string;
  demoPhotos: { entry: boolean; parkingArea: boolean };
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
};

export function HostSetupScreen({
  navigation,
}: RootStackScreenProps<"HostSetup">) {
  const { session, configured, emailConfigured } = useAuth();
  const [draft, setDraft] = useState<SpotDraft>(emptyDraft);
  const [dni, setDni] = useState("");
  const [spots, setSpots] = useState<DemoHostSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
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
    setDni("");
    setEditingId(null);
    setError("");
    setShowForm(true);
  };
  const startEdit = (spot: DemoHostSpot) => {
    setDraft({
      ...spot,
      destinationDistanceMeters: String(spot.destinationDistanceMeters),
      demoPhotos: {
        entry: spot.demoPhotos?.entry ?? false,
        parkingArea: spot.demoPhotos?.parkingArea ?? false,
      },
    });
    setDni("");
    setEditingId(spot.id);
    setError("");
    setShowForm(true);
  };

  const submit = async () => {
    setError("");
    if (!ownerId) return;
    if (!draft.ownerName.trim() || !draft.ownerLastName.trim())
      return setError("Completá tu nombre y apellido.");
    if (!/^\d{7,8}$/.test(dni.replace(/\D/g, "")))
      return setError("Ingresá un DNI de prueba de 7 u 8 dígitos.");
    if (!/^\S+@\S+\.\S+$/.test(draft.contactEmail.trim()))
      return setError("Ingresá un email de contacto válido.");
    if (
      !draft.garageName.trim() ||
      !draft.address.trim() ||
      !draft.locality.trim()
    )
      return setError("Completá el nombre del garage y la dirección.");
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
    if (!draft.demoPhotos.entry || !draft.demoPhotos.parkingArea)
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
        id: editingId ?? `host-${ownerId}-${Date.now()}`,
        ownerId,
        identityCheck: "demo_format_only",
        status: "in_review",
        source: "host",
        listingMode: previous?.listingMode,
        reviewNote: "",
        updatedAt: new Date().toISOString(),
      };
      const next = previous
        ? all.map((spot) => (spot.id === saved.id ? saved : spot))
        : [...all, saved];
      await saveDemoHostSpots(next);
      setSpots(
        next.filter(
          (spot) => spot.ownerId === ownerId && spot.source === "host",
        ),
      );
      setShowForm(false);
      setEditingId(null);
      setDni("");
    } catch {
      setError(
        "No pudimos guardar la publicación de demostración. Probá de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (
    spot: DemoHostSpot,
    status: DemoHostSpot["status"],
  ) => {
    if (!ownerId) return;
    setBusy(true);
    try {
      const all = await loadDemoHostSpots();
      const next = all.map((item) =>
        item.id === spot.id
          ? { ...item, status, updatedAt: new Date().toISOString() }
          : item,
      );
      await saveDemoHostSpots(next);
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

  if (!session) {
    return (
      <Screen scrollable contentStyle={styles.content}>
        <View style={styles.brandRow}>
          <BrandMark />
          <AppText variant="label">IZIPARK · ANFITRIÓN</AppText>
        </View>
        <Surface elevated style={styles.hero}>
          <AppText color="onPrimary" variant="caption">
            ESPACIO PARA ANFITRIONES
          </AppText>
          <AppText color="onPrimary" variant="display">
            Publicá y administrá tu garage.
          </AppText>
          <AppText color="onPrimaryMuted">
            El acceso y las herramientas de anfitrión tienen un recorrido
            propio.
          </AppText>
        </Surface>
        <Surface style={styles.notice}>
          <AppText variant="bodyStrong">Alta simulada</AppText>
          <AppText color="muted" variant="caption">
            No ingreses un DNI real. La identidad y la revisión son de
            demostración; no se procesan publicaciones reales.
          </AppText>
        </Surface>
        <Surface style={styles.section}>
          <AppText variant="title">Ya tengo cuenta</AppText>
          <AppText color="muted" variant="caption">
            Iniciá sesión para administrar tus publicaciones.
          </AppText>
          {emailConfigured ? (
            <Action
              label="Iniciar sesión con email"
              onPress={() =>
                navigation.navigate("EmailAuth", {
                  mode: "sign-in",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
          {configured ? (
            <Action
              label="Iniciar sesión con celular"
              variant={emailConfigured ? "secondary" : "primary"}
              onPress={() =>
                navigation.navigate("PhoneAuth", {
                  mode: "sign-in",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
        </Surface>
        <Surface style={styles.section}>
          <AppText variant="title">Crear cuenta de anfitrión</AppText>
          <AppText color="muted" variant="caption">
            Registrate para cargar tu garage y enviarlo a revisión.
          </AppText>
          {emailConfigured ? (
            <Action
              label="Crear cuenta con email"
              variant="secondary"
              onPress={() =>
                navigation.navigate("EmailAuth", {
                  mode: "sign-up",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
          {configured ? (
            <Action
              label="Crear cuenta con celular"
              variant="secondary"
              onPress={() =>
                navigation.navigate("PhoneAuth", {
                  mode: "sign-up",
                  afterAuthRoute: "HostHome",
                })
              }
            />
          ) : null}
          {!configured && !emailConfigured ? (
            <AppText color="muted" variant="caption">
              No hay métodos de autenticación configurados en este entorno.
            </AppText>
          ) : null}
        </Surface>
        <Action
          label="Volver"
          variant="secondary"
          onPress={() => navigation.goBack()}
        />
      </Screen>
    );
  }

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label">IZIPARK · ANFITRIÓN</AppText>
      </View>
      <WhereToCard />
      <Surface elevated style={styles.hero}>
        <AppText color="onPrimary" variant="caption">
          ESPACIO PARA ANFITRIONES
        </AppText>
        <AppText color="onPrimary" variant="display">
          Tus garages
        </AppText>
        <AppText color="onPrimaryMuted">
          Creá una publicación, seguí su revisión y administrá su estado.
        </AppText>
      </Surface>
      {!showForm ? (
        <>
          <Surface style={styles.notice}>
            <AppText variant="bodyStrong">
              Publicaciones de demostración
            </AppText>
            <AppText color="muted" variant="caption">
              Solo las aprobadas se incorporan al catálogo. Su disponibilidad
              sigue sin verificar hasta integrar operación real.
            </AppText>
          </Surface>
          {loading ? (
            <AppText color="muted">Cargando tus publicaciones…</AppText>
          ) : null}
          {spots.map((spot) => (
            <SpotOwnerCard
              key={spot.id}
              spot={spot}
              busy={busy}
              onEdit={() => startEdit(spot)}
              onPause={() => void changeStatus(spot, "paused")}
              onResume={() => void changeStatus(spot, "approved")}
              onArchive={() => void changeStatus(spot, "archived")}
            />
          ))}
          {!spots.length && !loading ? (
            <Surface style={styles.section}>
              <AppText variant="title">
                Todavía no publicaste una cochera
              </AppText>
              <AppText color="muted">
                La carga te va a pedir datos del titular, ubicación, capacidad,
                horarios, precios y reglas.
              </AppText>
            </Surface>
          ) : null}
          <Action label="Crear nueva publicación" onPress={startNew} />
          <Action
            label="Simular revisión de publicaciones"
            variant="secondary"
            onPress={() => navigation.navigate("HostReview")}
          />
          <Action
            label="Volver a Mi cuenta"
            variant="secondary"
            onPress={() => navigation.navigate("HostHome")}
          />
        </>
      ) : (
        <>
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
              onChangeText={(v) => update("address", v)}
              placeholder="Calle y altura"
            />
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
                variant={draft.covered === "covered" ? "primary" : "secondary"}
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
                    ? "✓ Ingreso adjunto"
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
                    ? "✓ Espacio adjunto"
                    : "Adjuntar foto del espacio"
                }
                variant={draft.demoPhotos.parkingArea ? "primary" : "secondary"}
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
          <Surface style={styles.notice}>
            <AppText variant="title">3 · Envío a revisión</AppText>
            <AppText color="muted" variant="caption">
              Se enviará una publicación de prueba. No aparece en el catálogo
              hasta que la apruebe el administrador simulado.
            </AppText>
            {error ? (
              <AppText
                accessibilityRole="alert"
                variant="caption"
                style={styles.error}
              >
                {error}
              </AppText>
            ) : null}
            <Action
              disabled={busy}
              label={busy ? "Enviando…" : "Enviar garage a revisión"}
              onPress={() => void submit()}
            />
            <Action
              disabled={busy}
              label="Cancelar"
              variant="secondary"
              onPress={() => {
                setShowForm(false);
                setEditingId(null);
                setError("");
              }}
            />
          </Surface>
        </>
      )}
    </Screen>
  );
}

function SpotOwnerCard({
  spot,
  busy,
  onEdit,
  onPause,
  onResume,
  onArchive,
}: {
  spot: DemoHostSpot;
  busy: boolean;
  onEdit: () => void;
  onPause: () => void;
  onResume: () => void;
  onArchive: () => void;
}) {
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
  return (
    <Surface style={styles.section}>
      <AppText variant="title">{spot.garageName}</AppText>
      <AppText color="muted">
        {spot.address} · {spot.locality}
      </AppText>
      <AppText color="primary" variant="label">
        {labels[spot.status]}
      </AppText>
      {spot.reviewNote ? (
        <AppText color="muted" variant="caption">
          Revisión: {spot.reviewNote}
        </AppText>
      ) : null}
      {spot.status !== "archived" ? (
        <Action
          disabled={busy}
          label="Editar publicación"
          variant="secondary"
          onPress={onEdit}
        />
      ) : null}
      {spot.status === "approved" ? (
        <Action
          disabled={busy}
          label="Pausar publicación"
          variant="secondary"
          onPress={onPause}
        />
      ) : null}
      {spot.status === "paused" ? (
        <Action
          disabled={busy}
          label="Reactivar publicación"
          onPress={onResume}
        />
      ) : null}
      {spot.status !== "archived" ? (
        <Action
          disabled={busy}
          label="Archivar publicación"
          variant="secondary"
          onPress={onArchive}
        />
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  hero: {
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  section: { gap: spacing.md, backgroundColor: colors.resultCard },
  notice: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.primaryMuted,
  },
  error: { color: "#8E2D25" },
  row: { flexDirection: "row", gap: spacing.md },
  choiceRow: { flexDirection: "row", gap: spacing.sm },
  choiceColumn: { gap: spacing.sm },
  choice: { flex: 1, paddingHorizontal: spacing.sm },
  half: { flex: 1, minWidth: 0 },
});
