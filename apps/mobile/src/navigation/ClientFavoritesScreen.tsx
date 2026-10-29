import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import { Action, AppText, Entrance, Screen, Surface } from "../components";
import { parkingOptions, type ParkingOption } from "../home/fixtures";
import { ParkingResultCard } from "../home/ParkingResultCard";
import { colors, spacing } from "../theme";
import { loadDemoHostSpots } from "./demoHostSpots";
import { loadClientFavoriteIds, saveClientFavoriteIds } from "./clientFeedback";
import { toParkingOption } from "./hostSpotCatalog";
import type { RootStackScreenProps } from "./types";

export function ClientFavoritesScreen({
  navigation,
}: RootStackScreenProps<"ClientFavorites">) {
  const { session } = useAuth();
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [options, setOptions] = useState<ParkingOption[]>([...parkingOptions]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const userId = session?.user.id;
      if (!userId) {
        setFavoriteIds([]);
        setLoading(false);
        return () => {
          active = false;
        };
      }
      setLoading(true);
      void Promise.all([loadClientFavoriteIds(userId), loadDemoHostSpots()])
        .then(([ids, spots]) => {
          if (!active) return;
          const hostOptions = spots
            .filter((spot) => spot.status === "approved")
            .flatMap((spot) => {
              const option = toParkingOption(spot);
              return option ? [option] : [];
            });
          setFavoriteIds(ids);
          setOptions([...parkingOptions, ...hostOptions]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [session?.user.id]),
  );

  const favorites = options.filter((option) => favoriteIds.includes(option.id));
  const toggleFavorite = (optionId: string) => {
    const next = favoriteIds.filter((id) => id !== optionId);
    setFavoriteIds(next);
    if (session?.user.id) void saveClientFavoriteIds(session.user.id, next);
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Surface style={styles.header}>
        <AppText variant="title">Tus lugares y ayuda</AppText>
        <AppText color="muted">
          Guardá lugares para volver a encontrarlos o avisá si algo necesita
          corregirse.
        </AppText>
        <Action
          label="Reportar un problema con la app"
          variant="secondary"
          onPress={() =>
            navigation.navigate("ReportIssue", {
              sourceScreen: "ClientFavorites",
              category: "app_problem",
            })
          }
        />
      </Surface>
      <AppText variant="title">Mis favoritos</AppText>
      {!session ? (
        <Surface style={styles.empty}>
          <AppText variant="title">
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
        <Surface style={styles.empty}>
          <AppText color="muted">Cargando favoritos…</AppText>
        </Surface>
      ) : favorites.length ? (
        <View style={styles.list}>
          {favorites.map((option, index) => (
            <Entrance key={option.id} delay={index * 35}>
              <ParkingResultCard
                option={option}
                rank={index + 1}
                isFavorite
                onToggleFavorite={() => toggleFavorite(option.id)}
                onPress={() =>
                  navigation.navigate("ParkingOptionDetail", {
                    optionId: option.id,
                  })
                }
              />
            </Entrance>
          ))}
        </View>
      ) : (
        <Surface style={styles.empty}>
          <AppText variant="title">Todavía no guardaste lugares</AppText>
          <AppText color="muted">
            Tocá el corazón de una opción para agregarla a esta lista.
          </AppText>
          <Action
            label="Explorar estacionamientos"
            onPress={() => navigation.navigate("Home")}
          />
        </Surface>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  header: { gap: spacing.sm, backgroundColor: colors.primaryMuted },
  list: { gap: spacing.md },
  empty: { gap: spacing.md, alignItems: "flex-start" },
});
