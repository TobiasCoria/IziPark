import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { StyleSheet, View } from "react-native";
import type { AccountMovement } from "@izipark/contracts";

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
} from "../components";
import { parkingOptions, type ParkingOption } from "../home/fixtures";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import { loadDemoHostSpots } from "./demoHostSpots";
import { loadClientFavoriteIds, saveClientFavoriteIds } from "./clientFeedback";
import { loadApprovedHostCatalog, toParkingOption } from "./hostSpotCatalog";
import { loadAccountMovements } from "./accountMovements";
import type { RootStackScreenProps } from "./types";

export function ClientFavoritesScreen({
  navigation,
}: RootStackScreenProps<"ClientFavorites">) {
  const { session } = useAuth();
  const { darkMode } = useAppExperience();
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [options, setOptions] = useState<ParkingOption[]>([...parkingOptions]);
  const [loading, setLoading] = useState(true);
  const [movements, setMovements] = useState<AccountMovement[]>([]);
  const [movementHistoryAvailable, setMovementHistoryAvailable] = useState(true);
  const [expandedFavoriteId, setExpandedFavoriteId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const userId = session?.user.id;
      const accessToken = session?.access_token;
      if (!userId || !accessToken) {
        setFavoriteIds([]);
        setLoading(false);
        return () => {
          active = false;
        };
      }
      setLoading(true);
      setMovementHistoryAvailable(true);
      void loadAccountMovements(accessToken)
        .then(({ movements: accountMovements }) => {
          if (active) setMovements(accountMovements);
        })
        .catch(() => {
          if (active) {
            setMovements([]);
            setMovementHistoryAvailable(false);
          }
        });
      void Promise.all([
        loadClientFavoriteIds(userId),
        loadDemoHostSpots(),
        loadApprovedHostCatalog(),
      ])
        .then(([ids, spots, catalog]) => {
          if (!active) return;
          const hostOptions = spots
            .filter(
              (spot) =>
                spot.status === "approved" && spot.storage !== "supabase",
            )
            .flatMap((spot) => {
              const option = toParkingOption(spot);
              return option ? [option] : [];
            });
          setFavoriteIds(ids);
          const knownIds = new Set([
            ...parkingOptions.map(({ id }) => id),
            ...hostOptions.map(({ id }) => id),
          ]);
          setOptions([
            ...parkingOptions,
            ...hostOptions,
            ...catalog.filter(({ id }) => !knownIds.has(id)),
          ]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [session?.access_token, session?.user.id]),
  );

  const favorites = options.filter((option) => favoriteIds.includes(option.id));
  const toggleFavorite = (optionId: string) => {
    const next = favoriteIds.filter((id) => id !== optionId);
    setFavoriteIds(next);
    if (session?.user.id) void saveClientFavoriteIds(session.user.id, next);
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.pageHeading}>
        <AppText color="primary" variant="overline">
          TU ESPACIO
        </AppText>
        <AppText variant="subtitle">Guardados</AppText>
      </View>
      <Surface style={styles.header}>
        <View style={[styles.helpIcon, darkMode && styles.helpIconDark]}>
          <AppIcon name="info" size={16} color={darkMode ? darkColors.primaryText : colors.primary} />
        </View>
        <View style={styles.helpCopy}>
          <AppText variant="label">¿Necesitás ayuda?</AppText>
          <AppText color="muted" variant="caption">
            Avisanos si algo no funciona como esperabas.
          </AppText>
        </View>
        <Action
          accessibilityLabel="Reportar un problema con la app"
          label="Reportar"
          variant="secondary"
          onPress={() =>
            navigation.navigate("ReportIssue", {
              sourceScreen: "ClientFavorites",
              category: "app_problem",
            })
          }
          style={styles.helpAction}
        />
      </Surface>
      {!session ? (
        <Surface style={styles.empty}>
          <View style={[styles.emptyIcon, darkMode && styles.emptyIconDark]}>
            <AppIcon name="heart" size={20} color={darkMode ? darkColors.primaryText : colors.primary} />
          </View>
          <AppText variant="subtitle">
            Iniciá sesión para ver tus favoritos
          </AppText>
          <Action
            label="Ir al acceso de cliente"
            onPress={() =>
              navigation.navigate("CustomerAccess", { mode: "sign-in" })
            }
          />
        </Surface>
      ) : loading ? (
        <StatePanel
          kind="loading"
          title="Cargando tus favoritos"
          description="Un momento, estamos actualizando tus lugares guardados."
        />
      ) : favorites.length ? (
        <View style={styles.list}>
          <View style={styles.sectionHeading}>
            <AppText variant="label">Tus lugares</AppText>
            <View style={styles.countPill}>
              <AppText color="primary" variant="caption">
                {favorites.length}
              </AppText>
            </View>
          </View>
          {favorites.map((option, index) => (
            <Entrance key={option.id} delay={index * 35}>
              <FavoriteGarageCard
                option={option}
                visits={movements.filter(
                  (movement) =>
                    movement.kind === "garage_visit" &&
                    movement.details.spaceId === option.id,
                )}
                visitHistoryAvailable={movementHistoryAvailable}
                expanded={expandedFavoriteId === option.id}
                onPress={() =>
                  setExpandedFavoriteId((current) =>
                    current === option.id ? null : option.id,
                  )
                }
                onRemove={() => toggleFavorite(option.id)}
                onOpen={() => navigation.navigate("ParkingOptionDetail", { optionId: option.id })}
              />
            </Entrance>
          ))}
        </View>
      ) : (
        <Surface style={styles.empty}>
          <View style={[styles.emptyIcon, darkMode && styles.emptyIconDark]}>
            <AppIcon name="heart" size={20} color={darkMode ? darkColors.primaryText : colors.primary} />
          </View>
          <AppText color="primary" variant="overline">
            TU COLECCIÓN
          </AppText>
          <AppText variant="subtitle">Sin guardados todavía</AppText>
          <AppText color="muted" variant="caption" style={styles.emptyDescription}>
            Guardá una cochera o estacionamiento desde el mapa y la próxima vez
            lo encontrás rápido.
          </AppText>
          <Action
            label="Explorar el mapa"
            onPress={() => navigation.navigate("Home")}
            style={styles.exploreAction}
          />
        </Surface>
      )}
    </Screen>
  );
}

function FavoriteGarageCard({
  option,
  visits,
  visitHistoryAvailable,
  expanded,
  onPress,
  onRemove,
  onOpen,
}: {
  option: ParkingOption;
  visits: AccountMovement[];
  visitHistoryAvailable: boolean;
  expanded: boolean;
  onPress: () => void;
  onRemove: () => void;
  onOpen: () => void;
}) {
  const { darkMode } = useAppExperience();
  return (
    <Surface style={styles.favoriteCard}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={`${option.title}, ${option.address}. ${expanded ? "Ocultar" : "Ver"} visitas.`}
        accessibilityState={{ expanded }}
        onPress={onPress}
        style={({ pressed }) => [styles.favoriteSummary, pressed && styles.pressed]}
      >
        <View style={styles.favoriteCopy}>
          <AppText variant="label" numberOfLines={1}>{option.title}</AppText>
          <AppText color="muted" variant="caption" numberOfLines={1}>{option.address}</AppText>
        </View>
        <AppIcon name={expanded ? "chevron-up" : "chevron-down"} size={16} color={darkMode ? darkColors.primaryText : colors.primary} />
      </AnimatedPressable>
      {expanded ? (
        <View style={[styles.visitDetails, darkMode && styles.visitDetailsDark]}>
          <AppText color="primary" variant="overline">VISITAS REGISTRADAS</AppText>
          {!visitHistoryAvailable ? (
            <AppText color="muted" variant="caption">No pudimos consultar las visitas ahora. Probá de nuevo más tarde.</AppText>
          ) : visits.length ? visits.map((visit) => (
            <View key={visit.id} style={styles.visitRow}>
              <View style={[styles.visitDot, darkMode && styles.visitDotDark]} />
              <AppText color="muted" variant="caption">
                {new Date(visit.createdAt).toLocaleString("es-AR", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </AppText>
            </View>
          )) : (
            <AppText color="muted" variant="caption">
              Todavía no hay visitas registradas para este garage.
            </AppText>
          )}
          <View style={styles.favoriteActions}>
            <Action label="Ver garage" variant="secondary" onPress={onOpen} style={styles.favoriteAction} />
            <Action label="Quitar" variant="secondary" onPress={onRemove} style={styles.favoriteAction} />
          </View>
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  pageHeading: { gap: spacing.xs },
  header: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  helpIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.primaryMuted,
  },
  helpIconDark: { backgroundColor: darkColors.primaryMuted },
  helpCopy: { flex: 1, minWidth: 150, gap: 2 },
  helpAction: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  list: { gap: spacing.sm },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  countPill: {
    minWidth: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.primaryMuted,
  },
  empty: { gap: spacing.sm, alignItems: "flex-start", padding: spacing.md },
  emptyIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.primaryMuted,
  },
  emptyIconDark: { backgroundColor: darkColors.primaryMuted },
  emptyDescription: { maxWidth: 300 },
  exploreAction: { alignSelf: "stretch", marginTop: spacing.xs },
  favoriteCard: { padding: spacing.sm, gap: spacing.sm, borderRadius: radii.md },
  favoriteSummary: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  favoriteCopy: { flex: 1, minWidth: 0, gap: 2 },
  visitDetails: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  visitDetailsDark: { borderTopColor: darkColors.border },
  visitRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  visitDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accentStrong },
  visitDotDark: { backgroundColor: darkColors.accentStrong },
  favoriteActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  favoriteAction: { minHeight: 38, paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.78 },
});
