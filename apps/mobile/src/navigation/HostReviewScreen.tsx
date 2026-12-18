import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppText,
  BrandMark,
  Screen,
  StatePanel,
  StatusBadge,
  Surface,
  TextField,
} from "../components";
import { destinations } from "../home/fixtures";
import { colors, spacing } from "../theme";
import type { DemoHostSpot, DemoSpotListingMode } from "./demoHostSpots";
import { loadLocalDemoHostSpots, saveDemoHostSpots } from "./demoHostSpots";
import type { RootStackScreenProps } from "./types";

const emptyCatalogForm = {
  garageName: "",
  address: "",
  locality: "Rosario",
  referenceDestinationId: destinations[0]?.id ?? "monumento-bandera",
  destinationDistanceMeters: "300",
  description: "",
};

export function HostReviewScreen({
  navigation,
}: RootStackScreenProps<"HostReview">) {
  const { session } = useAuth();
  const [spots, setSpots] = useState<DemoHostSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyCatalogForm);
  const [catalogFormOpen, setCatalogFormOpen] = useState(false);
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);

  const refresh = async () =>
    setSpots(await loadLocalDemoHostSpots());
  useEffect(() => {
    let active = true;
    void loadLocalDemoHostSpots()
      .then((all) => {
        if (active) setSpots(all);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSpot = async (
    spot: DemoHostSpot,
    patch: Partial<DemoHostSpot>,
  ) => {
    setBusyId(spot.id);
    setError("");
    try {
      const all = await loadLocalDemoHostSpots();
      await saveDemoHostSpots(
        all.map((item) =>
          item.id === spot.id
            ? { ...item, ...patch, updatedAt: new Date().toISOString() }
            : item,
        ),
      );
      await refresh();
    } catch {
      setError("No pudimos actualizar esta publicación de demostración.");
    } finally {
      setBusyId(null);
    }
  };

  const saveCatalogEntry = async () => {
    setError("");
    if (
      !form.garageName.trim() ||
      !form.address.trim() ||
      !form.locality.trim() ||
      !form.description.trim() ||
      !/^\d+$/.test(form.destinationDistanceMeters)
    ) {
      setError(
        "Completá nombre, dirección, zona, distancia aproximada y descripción.",
      );
      return;
    }
    setBusyId(editingCatalogId ?? "new-catalog");
    try {
      const all = await loadLocalDemoHostSpots();
      const previous = editingCatalogId
        ? all.find((spot) => spot.id === editingCatalogId)
        : undefined;
      const entry: DemoHostSpot = {
        id: editingCatalogId ?? `catalog-${Date.now()}`,
        ownerId: "izipark-demo-catalog",
        ownerName: "Catálogo Izipark",
        ownerLastName: "",
        contactEmail: "",
        identityCheck: "not_applicable",
        demoPhotos: undefined,
        ...form,
        destinationDistanceMeters: Number(form.destinationDistanceMeters),
        garageType: "traditional",
        covered: "open",
        capacity: "",
        schedule: "",
        hourlyRate: "",
        weeklyRate: "",
        accessRules: "Consultar con el operador.",
        restrictions: "",
        status: previous?.status === "paused" ? "paused" : "approved",
        listingMode: "informational",
        reviewNote: "",
        source: "catalog",
        updatedAt: new Date().toISOString(),
      };
      await saveDemoHostSpots(
        previous
          ? all.map((spot) => (spot.id === entry.id ? entry : spot))
          : [...all, entry],
      );
      await refresh();
      setForm(emptyCatalogForm);
      setEditingCatalogId(null);
      setCatalogFormOpen(false);
    } catch {
      setError("No pudimos guardar la ficha informativa.");
    } finally {
      setBusyId(null);
    }
  };

  const editCatalogEntry = (spot: DemoHostSpot) => {
    setForm({
      ...emptyCatalogForm,
      ...spot,
      destinationDistanceMeters: String(spot.destinationDistanceMeters),
    });
    setEditingCatalogId(spot.id);
    setCatalogFormOpen(true);
  };

  if (!session) {
    return (
      <Screen scrollable contentStyle={styles.content}>
        <Surface>
          <AppText variant="title">Acceso requerido</AppText>
          <Action label="Volver" onPress={() => navigation.goBack()} />
        </Surface>
      </Screen>
    );
  }

  const pending = spots.filter(
    (spot) => spot.source === "host" && spot.status === "in_review",
  );
  const catalog = spots.filter((spot) => spot.source === "catalog");
  const approvedHosts = spots.filter(
    (spot) =>
      spot.source === "host" &&
      ["approved", "paused", "archived"].includes(spot.status),
  );

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Action label="Volver" variant="secondary" onPress={() => navigation.goBack()} />
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label">IZIPARK · ADMINISTRACIÓN DE PRUEBA</AppText>
      </View>
      <Surface elevated style={styles.hero}>
        <AppText color="onPrimary" variant="caption">
          HERRAMIENTAS DE PRODUCTO
        </AppText>
        <AppText color="onPrimary" variant="display">
          Revisión y catálogo
        </AppText>
        <AppText color="onPrimaryMuted">
          Esta pantalla simula operaciones internas. Cualquier persona con la
          app puede usarla; no representa un control real.
        </AppText>
      </Surface>
      {error ? (
        <Surface style={styles.errorSurface}>
          <AppText accessibilityRole="alert" style={styles.error}>
            {error}
          </AppText>
        </Surface>
      ) : null}
      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        EN REVISIÓN · {pending.length}
      </AppText>
      {loading ? (
        <StatePanel
          kind="loading"
          title="Cargando publicaciones"
          description="Estamos buscando los envíos pendientes de revisión."
        />
      ) : pending.length ? (
        pending.map((spot) => (
          <Surface key={spot.id} style={styles.card}>
            <AppText variant="title">{spot.garageName}</AppText>
            <AppText>
              {spot.ownerName} {spot.ownerLastName} · {spot.address},{" "}
              {spot.locality}
            </AppText>
            <AppText color="muted" variant="caption">
              Identidad: DNI con formato de prueba válido · sin verificar.
              Fotos: ingreso{" "}
              {spot.demoPhotos?.entry ? "adjunta (simulada)" : "faltante"},
              espacio{" "}
              {spot.demoPhotos?.parkingArea ? "adjunto (simulado)" : "faltante"}
              .
            </AppText>
            <AppText color="muted" variant="caption">
              {spot.capacity} plazas · {spot.schedule} · ARS {spot.hourlyRate}/h
              · ARS {spot.weeklyRate}/semana
            </AppText>
            <AppText color="muted" variant="caption">
              {spot.covered === "covered" ? "Techado" : "Descubierto"} ·{" "}
              {spot.garageType === "private"
                ? "Cochera privada"
                : "Estacionamiento tradicional"}
            </AppText>
            <AppText color="muted" variant="caption">
              Acceso: {spot.accessRules} · Restricciones: {spot.restrictions}
            </AppText>
            <AppText color="muted" variant="caption">
              {spot.description}
            </AppText>
            <AppText color="accent" variant="label">
              Ubicación y disponibilidad aún sin verificar
            </AppText>
            <Action
              disabled={busyId === spot.id}
              label="Aprobar · publicar como reservable demo"
              onPress={() =>
                void updateSpot(spot, {
                  status: "approved",
                  listingMode: "reservable",
                  reviewNote:
                    "Aprobada en modo demostración. Identidad, dirección y disponibilidad no están verificadas.",
                })
              }
            />
            <Action
              disabled={busyId === spot.id}
              label="Aprobar · solo informativa"
              variant="secondary"
              onPress={() =>
                void updateSpot(spot, {
                  status: "approved",
                  listingMode: "informational",
                  reviewNote:
                    "Publicada como referencia informativa; no reservable.",
                })
              }
            />
            <Action
              disabled={busyId === spot.id}
              label="Solicitar cambios"
              variant="secondary"
              onPress={() =>
                void updateSpot(spot, {
                  status: "changes_requested",
                  reviewNote:
                    "Completá o verificá dirección, acceso y referencias antes de reenviar.",
                })
              }
            />
          </Surface>
        ))
      ) : (
        <StatePanel
          kind="empty"
          title="No hay publicaciones pendientes"
          description="Los nuevos envíos aparecerán acá para revisión manual."
        />
      )}

      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        PLAZAS INFORMATIVAS · {catalog.length}
      </AppText>
      {catalog.map((spot) => (
        <Surface key={spot.id} style={styles.card}>
          <AppText variant="title">{spot.garageName}</AppText>
          <AppText color="muted">
            {spot.address} · {spot.locality}
          </AppText>
          <StatusBadge
            label={spot.status === "approved"
              ? "Visible en el catálogo"
              : spot.status === "paused"
                ? "Pausada"
                : "Archivada"}
            tone={spot.status === "approved" ? "published" : "neutral"}
          />
          {spot.status !== "archived" ? (
            <Action
              label="Editar ficha"
              variant="secondary"
              onPress={() => editCatalogEntry(spot)}
            />
          ) : null}
          {spot.status === "approved" ? (
            <Action
              label="Pausar ficha"
              variant="secondary"
              onPress={() => void updateSpot(spot, { status: "paused" })}
            />
          ) : null}
          {spot.status === "paused" ? (
            <Action
              label="Volver a publicar"
              onPress={() => void updateSpot(spot, { status: "approved" })}
            />
          ) : null}
          {spot.status !== "archived" ? (
            <Action
              label="Archivar ficha"
              variant="secondary"
              onPress={() => void updateSpot(spot, { status: "archived" })}
            />
          ) : null}
        </Surface>
      ))}
      <Action
        label={
          catalogFormOpen ? "Cancelar edición" : "Agregar plaza informativa"
        }
        variant="secondary"
        onPress={() => {
          setCatalogFormOpen((open) => !open);
          setEditingCatalogId(null);
          setForm(emptyCatalogForm);
        }}
      />
      {catalogFormOpen ? (
        <Surface style={styles.card}>
          <AppText variant="title">
            {editingCatalogId
              ? "Editar ficha informativa"
              : "Incorporar plaza al catálogo"}
          </AppText>
          <TextField
            label="Nombre del lugar"
            value={form.garageName}
            onChangeText={(v) =>
              setForm((current) => ({ ...current, garageName: v }))
            }
            placeholder="Ej.: Estacionamiento Municipal"
          />
          <TextField
            label="Dirección o referencia"
            value={form.address}
            onChangeText={(v) =>
              setForm((current) => ({ ...current, address: v }))
            }
            placeholder="Calle y altura"
          />
          <TextField
            label="Localidad"
            value={form.locality}
            onChangeText={(v) =>
              setForm((current) => ({ ...current, locality: v }))
            }
            placeholder="Rosario"
          />
          <AppText variant="label">Zona de referencia</AppText>
          <View style={styles.choiceColumn}>
            {destinations.map((destination) => (
              <Action
                key={destination.id}
                label={destination.name}
                variant={
                  form.referenceDestinationId === destination.id
                    ? "primary"
                    : "secondary"
                }
                onPress={() =>
                  setForm((current) => ({
                    ...current,
                    referenceDestinationId: destination.id,
                  }))
                }
              />
            ))}
          </View>
          <TextField
            label="Distancia aproximada · metros"
            value={form.destinationDistanceMeters}
            onChangeText={(v) =>
              setForm((current) => ({
                ...current,
                destinationDistanceMeters: v.replace(/\D/g, ""),
              }))
            }
            keyboardType="number-pad"
          />
          <TextField
            label="Qué debería saber el usuario"
            value={form.description}
            onChangeText={(v) =>
              setForm((current) => ({ ...current, description: v }))
            }
            placeholder="Referencia pública, no confirma disponibilidad ni precio"
            multiline
          />
          <AppText color="muted" variant="caption">
            La ficha se publica como informativa y no puede reservarse desde la
            app. Punto cartográfico aproximado.
          </AppText>
          <Action
            disabled={busyId === (editingCatalogId ?? "new-catalog")}
            label="Guardar ficha en catálogo"
            onPress={() => void saveCatalogEntry()}
          />
        </Surface>
      ) : null}

      <AppText color="muted" variant="caption" style={styles.groupHeading}>
        GARAGES DE ANFITRIÓN · {approvedHosts.length}
      </AppText>
      {approvedHosts.map((spot) => (
        <Surface key={spot.id} style={styles.card}>
          <AppText variant="title">{spot.garageName}</AppText>
          <AppText color="muted">
            {spot.address} · {spot.status} ·{" "}
            {spot.listingMode ?? "sin clasificación"}
          </AppText>
        </Surface>
      ))}
      <Action
        label="Volver a anfitrión"
        variant="secondary"
        onPress={() => navigation.navigate("HostSetup")}
      />
      <Action
        label="Volver a Mi cuenta"
        variant="secondary"
        onPress={() => navigation.navigate("HostAccount")}
      />
    </Screen>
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
  card: { gap: spacing.md, backgroundColor: colors.resultCard },
  errorSurface: { borderColor: "#DBA7A0", backgroundColor: "#FCEDEA" },
  error: { color: "#8E2D25" },
  groupHeading: { marginTop: spacing.sm, fontWeight: "700", letterSpacing: 1 },
  choiceColumn: { gap: spacing.sm },
});
