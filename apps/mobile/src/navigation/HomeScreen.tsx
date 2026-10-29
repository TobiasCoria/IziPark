import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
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
import { destinations, parkingOptions } from "../home/fixtures";
import type { Destination, ParkingOption } from "../home/fixtures";
import { ParkingResultCard } from "../home/ParkingResultCard";
import { ParkingResultsMap } from "../home/ParkingResultsMap";
import { searchParking, suggestDestinations } from "../home/search";
import { colors, radii, spacing } from "../theme";
import type { DemoHostSpot } from "./demoHostSpots";
import { loadDemoHostSpots } from "./demoHostSpots";
import { toParkingOption } from "./hostSpotCatalog";
import { loadClientFavoriteIds, saveClientFavoriteIds } from "./clientFeedback";
import { loadParkingRatingSummary } from "./parkingRatings";
import { useAppExperience } from "./AppExperience";
import type { RootStackScreenProps } from "./types";
import { WhereToCard } from "./WhereToCard";

type ResultsFilter = "all" | "private" | "informational";

export function HomeScreen({ navigation }: RootStackScreenProps<"Home">) {
  const { session } = useAuth();
  const { setDestinationChosen } = useAppExperience();
  const [query, setQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [results, setResults] = useState<readonly ParkingOption[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [resultsFilter, setResultsFilter] = useState<ResultsFilter>("all");
  const [approvedHostSpots, setApprovedHostSpots] = useState<DemoHostSpot[]>(
    [],
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [ratingSummaries, setRatingSummaries] = useState<
    Record<string, { average?: number; count: number }>
  >({});
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadDemoHostSpots().then((spots) => {
        if (active)
          setApprovedHostSpots(
            spots.filter((spot) => spot.status === "approved"),
          );
      });
      return () => {
        active = false;
      };
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all(
        results.map(
          async (option) =>
            [option.id, await loadParkingRatingSummary(option.id)] as const,
        ),
      ).then((entries) => {
        if (!active) return;
        setRatingSummaries(
          Object.fromEntries(
            entries.flatMap(([id, summary]) =>
              summary
                ? [
                    [
                      id,
                      {
                        average: summary.average ?? undefined,
                        count: summary.count,
                      },
                    ],
                  ]
                : [],
            ),
          ),
        );
      });
      return () => {
        active = false;
      };
    }, [results]),
  );
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const userId = session?.user.id;
      if (!userId) {
        setFavoriteIds([]);
        return () => {
          active = false;
        };
      }
      void loadClientFavoriteIds(userId).then((ids) => {
        if (active) setFavoriteIds(ids);
      });
      return () => {
        active = false;
      };
    }, [session?.user.id]),
  );
  const toggleFavorite = (optionId: string) => {
    if (!session?.user.id) {
      navigation.navigate("CustomerAccess", { mode: "sign-in" });
      return;
    }
    const next = favoriteIds.includes(optionId)
      ? favoriteIds.filter((id) => id !== optionId)
      : [...favoriteIds, optionId];
    setFavoriteIds(next);
    void saveClientFavoriteIds(session.user.id, next);
  };
  const availableOptions = [
    ...parkingOptions,
    ...approvedHostSpots.flatMap((spot) => {
      const option = toParkingOption(spot);
      return option ? [option] : [];
    }),
  ];
  const isShowingAlternativeDestinations = hasSearched && results.length === 0;
  const suggestedDestinations = isShowingAlternativeDestinations
    ? destinations
    : suggestDestinations(query, destinations);
  const suggestedDestinationRows = Array.from(
    { length: Math.ceil(suggestedDestinations.length / 2) },
    (_, rowIndex) =>
      suggestedDestinations.slice(rowIndex * 2, rowIndex * 2 + 2),
  );

  const runSearch = (destinationQuery: string) => {
    const normalizedQuery = destinationQuery.trim();
    setDestinationChosen(normalizedQuery.length > 0);
    setQuery(destinationQuery);
    setSearchedQuery(normalizedQuery);
    setResults(searchParking(normalizedQuery, destinations, availableOptions));
    setHasSearched(true);
    setResultsFilter("all");
  };

  const handleQueryChange = (value: string) => {
    setDestinationChosen(false);
    setQuery(value);
    setHasSearched(false);
    setResults([]);
  };

  const privateOptions = results.filter(
    (option) => option.kind === "private_space",
  );
  const informationalOptions = results.filter(
    (option) => option.kind !== "private_space",
  );
  const visiblePrivateOptions =
    resultsFilter === "informational" ? [] : privateOptions;
  const visibleInformationalOptions =
    resultsFilter === "private" ? [] : informationalOptions;
  const resultDestination = results.length
    ? destinations.find(
        (destination) => destination.id === results[0]?.destinationId,
      )
    : undefined;

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <BrandMark />
        <AppText variant="label" style={styles.brandName}>
          IZIPARK
        </AppText>
        <View style={styles.locationPill}>
          <View style={styles.locationDot} />
          <AppText color="accent" variant="caption">
            ROSARIO
          </AppText>
        </View>
        <AnimatedPressable
          accessibilityHint="Abre tu cuenta para iniciar sesión o crear una cuenta"
          accessibilityLabel="Cuenta Izipark"
          accessibilityRole="button"
          onPress={() =>
            session
              ? navigation.navigate("AccountHome")
              : navigation.navigate("Welcome")
          }
          style={({ pressed }) => [
            styles.accountButton,
            pressed && styles.accountButtonPressed,
          ]}
        >
          <AppIcon name="user" size={18} color={colors.primary} />
        </AnimatedPressable>
      </View>

      <WhereToCard />

      {!hasSearched || results.length === 0 ? (
        <Surface elevated style={styles.heroCard}>
          <View pointerEvents="none" style={styles.heroRouteArt}>
            <View style={styles.heroRoadOne} />
            <View style={styles.heroRoadTwo} />
            <View style={styles.heroRoutePoint} />
          </View>
          <View style={styles.heroContent}>
            <View style={styles.heroKicker}>
              <View style={styles.heroKickerDot} />
              <AppText color="accent" variant="caption" style={styles.eyebrow}>
                {isShowingAlternativeDestinations
                  ? "VOLVAMOS A BUSCAR"
                  : "ESTACIONÁ MÁS FÁCIL"}
              </AppText>
            </View>
            <AppText
              color="onPrimary"
              variant="display"
              style={styles.heroTitle}
            >
              {isShowingAlternativeDestinations
                ? "Probemos con otro destino."
                : "Encontrá dónde estacionar."}
            </AppText>
            <AppText color="onPrimaryMuted" style={styles.heroDescription}>
              {isShowingAlternativeDestinations
                ? "Elegí un lugar de Rosario y explorá las referencias cercanas."
                : "Buscá por lugar o dirección y compará opciones cerca."}
            </AppText>
          </View>
          <View style={styles.demoNote}>
            <AppText color="onPrimaryMuted" variant="caption">
              Demo de Rosario · datos OSM y ejemplos ficticios · sin
              disponibilidad ni precios confirmados
            </AppText>
          </View>
        </Surface>
      ) : null}

      <Surface
        elevated
        style={[
          styles.searchPanel,
          hasSearched && results.length > 0 && styles.searchPanelCompact,
        ]}
      >
        <TextField
          accessibilityHint="Ingresá el nombre o la dirección de tu destino, o elegí una sugerencia"
          autoCapitalize="words"
          autoCorrect={false}
          hint={
            hasSearched && results.length > 0
              ? "Editá el destino para comparar otra zona."
              : "Podés escribir el nombre o una dirección. Ej.: Santa Fe 581."
          }
          leadingIcon={<AppIcon name="pin" size={18} color={colors.primary} />}
          label={
            hasSearched && results.length > 0
              ? "CAMBIAR DESTINO"
              : "¿A dónde vas?"
          }
          onChangeText={handleQueryChange}
          onSubmitEditing={() => runSearch(query)}
          placeholder="Monumento a la Bandera"
          returnKeyType="search"
          value={query}
        />
        <Action
          accessibilityHint="Busca opciones de estacionamiento en la demo"
          icon={<AppIcon name="search" color={colors.onPrimary} />}
          label={
            hasSearched && results.length > 0
              ? "Actualizar búsqueda"
              : "Buscar estacionamiento"
          }
          onPress={() => runSearch(query)}
        />
        {query.length > 0 ? (
          <Action
            accessibilityHint="Borra el destino y vuelve al inicio de la búsqueda"
            label="Limpiar destino"
            onPress={() => handleQueryChange("")}
            variant="secondary"
          />
        ) : null}
      </Surface>

      {!hasSearched || results.length === 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <AppText color="primary" variant="caption" style={styles.eyebrow}>
              ATAJOS DE ROSARIO
            </AppText>
            <AppText variant="title">
              {isShowingAlternativeDestinations
                ? "Probá con otro destino"
                : query.trim()
                  ? "Coincidencias"
                  : "Destinos sugeridos"}
            </AppText>
          </View>
          <AppText color="muted" variant="caption">
            {isShowingAlternativeDestinations
              ? "Elegí un destino disponible para volver a buscar."
              : suggestedDestinations.length > 0
                ? query.trim()
                  ? "Tocá un destino para buscar opciones cerca."
                  : "Elegí una opción para explorar lugares de Rosario."
                : "No encontramos coincidencias. Probá con Monumento, Estadio o Río Mío."}
          </AppText>
          <View style={styles.suggestions}>
            {suggestedDestinationRows.map((row, rowIndex) => (
              <Entrance delay={rowIndex * 45} key={row[0]?.id ?? rowIndex}>
                <View style={styles.suggestionRow}>
                  {row.map((destination) => (
                    <View key={destination.id} style={styles.destinationCell}>
                      <DestinationSuggestion
                        destination={destination}
                        onSelect={runSearch}
                      />
                    </View>
                  ))}
                </View>
              </Entrance>
            ))}
          </View>
        </View>
      ) : null}

      {hasSearched ? (
        <View accessibilityLiveRegion="polite" style={styles.section}>
          {results.length === 0 ? (
            <AppText variant="title">Opciones de estacionamiento</AppText>
          ) : null}

          {results.length > 0 ? (
            <>
              <Surface
                accessibilityLabel={`${results.length} opciones encontradas cerca de ${resultDestination?.name ?? searchedQuery}`}
                accessibilityRole="summary"
                style={styles.resultsHero}
              >
                <View pointerEvents="none" style={styles.heroRouteArt}>
                  <View style={styles.heroRoadOne} />
                  <View style={styles.heroRoadTwo} />
                  <View style={styles.heroRoutePoint} />
                </View>
                <View style={styles.resultsHeroTopline}>
                  <AppText
                    color="onPrimaryMuted"
                    variant="caption"
                    style={styles.eyebrow}
                  >
                    RESULTADOS CERCA DE
                  </AppText>
                  <View style={styles.resultsHeroCount}>
                    <AppText color="primary" variant="label">
                      {results.length} opciones
                    </AppText>
                  </View>
                </View>
                <AppText
                  color="onPrimary"
                  variant="display"
                  style={styles.resultsHeroTitle}
                >
                  {resultDestination?.name ?? searchedQuery}
                </AppText>
                <View style={styles.resultsHeroArea}>
                  <AppIcon name="pin" size={16} color={colors.accentStrong} />
                  <AppText color="onPrimaryMuted" variant="caption">
                    {resultDestination?.area ?? "Rosario, Santa Fe"}
                  </AppText>
                </View>
              </Surface>

              <View style={styles.mapHeading}>
                <AppText variant="title">Ubicaciones en el mapa</AppText>
                <AppText color="muted" variant="caption">
                  Tocá un marcador para ver sus datos. El mapa conserva todas
                  las ubicaciones aunque filtres las tarjetas.
                </AppText>
              </View>
              <View
                accessibilityLabel="Leyenda del mapa"
                accessibilityRole="summary"
                style={styles.mapLegend}
              >
                <MapLegendItem
                  color={colors.accentStrong}
                  label="Destino"
                  surface={colors.accentMuted}
                />
                <MapLegendItem
                  color={colors.mapDestination}
                  label="Registrado en OSM"
                  surface={colors.infoMuted}
                />
                <MapLegendItem
                  color={colors.primary}
                  label="Dato ficticio"
                  surface={colors.primaryMuted}
                />
              </View>

              <ParkingResultsMap
                key={results[0]!.destinationId}
                destination={resultDestination ?? destinations[0]!}
                options={results}
              />

              <View style={styles.filterSection}>
                <AppText variant="label">Filtrar resultados</AppText>
                <AppText color="muted" variant="caption">
                  Elegí qué opciones querés ver.
                </AppText>
                <View
                  accessibilityLabel="Filtrar resultados"
                  style={styles.filters}
                >
                  <ResultsFilterButton
                    count={results.length}
                    icon="list"
                    label="Todas"
                    onPress={() => setResultsFilter("all")}
                    selected={resultsFilter === "all"}
                  />
                  <ResultsFilterButton
                    count={privateOptions.length}
                    icon="garage"
                    label="Cocheras privadas"
                    onPress={() => setResultsFilter("private")}
                    selected={resultsFilter === "private"}
                  />
                  <ResultsFilterButton
                    count={informationalOptions.length}
                    icon="info"
                    label="Info sugerida"
                    onPress={() => setResultsFilter("informational")}
                    selected={resultsFilter === "informational"}
                  />
                </View>
              </View>

              {visiblePrivateOptions.length > 0 ? (
                <View style={styles.resultGroup}>
                  <AppText variant="title">
                    Cocheras privadas · demo ({visiblePrivateOptions.length})
                  </AppText>
                  <AppText color="muted" variant="caption">
                    Opciones ficticias; no indican disponibilidad real.
                  </AppText>
                  <View style={styles.results}>
                    {visiblePrivateOptions.map((option, index) => (
                      <Entrance delay={index * 45} key={option.id}>
                        <ParkingResultCard
                          option={option}
                          rank={index + 1}
                          ratingSummary={ratingSummaries[option.id]}
                          isFavorite={favoriteIds.includes(option.id)}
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
                </View>
              ) : null}

              {visibleInformationalOptions.length > 0 ? (
                <View style={styles.resultGroup}>
                  <AppText variant="title">
                    Referencias informativas (
                    {visibleInformationalOptions.length})
                  </AppText>
                  <AppText color="muted" variant="caption">
                    No se reservan ni se pagan desde Izipark.
                  </AppText>
                  <View style={styles.results}>
                    {visibleInformationalOptions.map((option, index) => (
                      <Entrance delay={index * 45} key={option.id}>
                        <ParkingResultCard
                          option={option}
                          rank={index + 1}
                          ratingSummary={ratingSummaries[option.id]}
                          isFavorite={favoriteIds.includes(option.id)}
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
                </View>
              ) : null}

              {visiblePrivateOptions.length === 0 &&
              visibleInformationalOptions.length === 0 ? (
                <Surface
                  accessibilityRole="summary"
                  style={styles.emptyFilterCard}
                >
                  <AppText variant="title">
                    {resultsFilter === "private"
                      ? "No hay cocheras privadas"
                      : resultsFilter === "informational"
                        ? "No hay referencias informativas"
                        : "No hay opciones para mostrar"}
                  </AppText>
                  <AppText color="muted">
                    {`Este destino no tiene opciones en el filtro elegido. Hay ${results.length} resultado${results.length === 1 ? "" : "s"} en total.`}
                  </AppText>
                  <Action
                    label={`Mostrar todas (${results.length})`}
                    onPress={() => setResultsFilter("all")}
                    variant="secondary"
                  />
                </Surface>
              ) : null}
            </>
          ) : (
            <Surface accessibilityRole="summary">
              <AppText variant="bodyStrong">
                {searchedQuery
                  ? "No encontramos ese destino"
                  : "Ingresá un destino"}
              </AppText>
              <AppText color="muted">
                {searchedQuery
                  ? `No encontramos opciones para “${searchedQuery}”. Revisá cómo lo escribiste o elegí uno de los destinos sugeridos.`
                  : "Escribí un destino o elegí una de las sugerencias para ver opciones de ejemplo."}
              </AppText>
            </Surface>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

interface DestinationSuggestionProps {
  destination: Destination;
  onSelect: (query: string) => void;
}

function DestinationSuggestion({
  destination,
  onSelect,
}: DestinationSuggestionProps) {
  return (
    <AnimatedPressable
      accessibilityHint={`Busca opciones de ejemplo cerca de ${destination.name}, ${destination.area}`}
      accessibilityLabel={`${destination.name}, ${destination.area}`}
      accessibilityRole="button"
      onPress={() => onSelect(destination.name)}
      style={({ pressed }) => [
        styles.destinationCard,
        pressed && styles.destinationCardPressed,
      ]}
    >
      <View style={styles.destinationCardTop}>
        <View style={styles.destinationMarker}>
          <AppIcon name="pin" size={19} color={colors.accentStrong} />
        </View>
        <View style={styles.destinationAction}>
          <AppIcon name="arrow-right" size={18} color={colors.primary} />
        </View>
      </View>
      <View style={styles.destinationCopy}>
        <AppText variant="label" numberOfLines={2}>
          {destination.name}
        </AppText>
        <View style={styles.destinationArea}>
          <AppIcon name="pin" size={13} color={colors.textMuted} />
          <AppText color="muted" variant="caption" numberOfLines={1}>
            {destination.area}
          </AppText>
        </View>
      </View>
    </AnimatedPressable>
  );
}

interface ResultsFilterButtonProps {
  count: number;
  icon: "list" | "garage" | "info";
  label: string;
  onPress: () => void;
  selected: boolean;
}

function ResultsFilterButton({
  count,
  icon,
  label,
  onPress,
  selected,
}: ResultsFilterButtonProps) {
  return (
    <AnimatedPressable
      accessibilityLabel={`${label}, ${count} opciones`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterButton,
        selected && styles.filterButtonSelected,
        pressed && styles.filterButtonPressed,
      ]}
    >
      <View
        style={[
          styles.filterIconBadge,
          selected && styles.filterIconBadgeSelected,
        ]}
      >
        <AppIcon
          name={icon}
          size={18}
          color={selected ? colors.onPrimary : colors.primary}
        />
      </View>
      <AppText
        color={selected ? "onPrimary" : "primary"}
        variant="caption"
        numberOfLines={2}
        style={styles.filterLabel}
      >
        {label}
      </AppText>
      <View
        style={[styles.filterCount, selected && styles.filterCountSelected]}
      >
        <AppText
          color={selected ? "primary" : "muted"}
          variant="caption"
          style={styles.filterCountText}
        >
          {count}
        </AppText>
      </View>
    </AnimatedPressable>
  );
}

function MapLegendItem({
  color,
  label,
  surface,
}: {
  color: string;
  label: string;
  surface: string;
}) {
  return (
    <View style={[styles.mapLegendItem, { backgroundColor: surface }]}>
      <View style={[styles.mapLegendDot, { backgroundColor: color }]} />
      <AppText color="muted" variant="caption">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  brandRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  brandName: {
    letterSpacing: 1.2,
  },
  locationPill: {
    marginLeft: "auto",
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.accentMuted,
  },
  locationDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  accountButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.secondarySurface,
  },
  accountButtonPressed: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primary,
  },
  heroCard: {
    position: "relative",
    overflow: "hidden",
    gap: spacing.lg,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 24,
    backgroundColor: colors.primaryPressed,
  },
  heroContent: {
    zIndex: 1,
    gap: spacing.md,
  },
  heroKicker: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.accentMuted,
  },
  heroKickerDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  heroTitle: {
    maxWidth: 280,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  heroDescription: {
    maxWidth: 250,
  },
  demoNote: {
    zIndex: 1,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "#3C795B",
  },
  heroRouteArt: {
    position: "absolute",
    top: -25,
    right: -15,
    width: 150,
    height: 165,
    opacity: 0.28,
  },
  heroRoadOne: {
    position: "absolute",
    top: -20,
    right: 53,
    width: 2,
    height: 220,
    backgroundColor: "#C2DCCE",
    transform: [{ rotate: "38deg" }],
  },
  heroRoadTwo: {
    position: "absolute",
    top: -20,
    right: -4,
    width: 2,
    height: 220,
    backgroundColor: "#C2DCCE",
    transform: [{ rotate: "-38deg" }],
  },
  heroRoutePoint: {
    position: "absolute",
    top: 50,
    right: 37,
    width: 18,
    height: 18,
    borderWidth: 4,
    borderColor: colors.accentMuted,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
  },
  eyebrow: {
    letterSpacing: 1.1,
    fontWeight: "700",
  },
  searchPanel: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderColor: colors.resultCardBorder,
    backgroundColor: colors.secondarySurface,
  },
  searchPanelCompact: {
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeading: {
    gap: spacing.xs,
  },
  suggestions: {
    gap: spacing.sm,
  },
  suggestionRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  destinationCell: {
    flex: 1,
    minWidth: 0,
  },
  filterSection: {
    gap: spacing.xs,
  },
  destinationCard: {
    minHeight: 148,
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.resultCardBorder,
    borderRadius: 22,
    backgroundColor: colors.surface,
  },
  destinationCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  destinationCardPressed: {
    borderColor: colors.primary,
    backgroundColor: colors.accentMuted,
  },
  destinationMarker: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.accentMuted,
  },
  destinationAction: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.primaryMuted,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  destinationCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  destinationArea: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  results: {
    gap: spacing.lg,
  },
  resultGroup: {
    gap: spacing.md,
  },
  filters: {
    marginTop: spacing.sm,
    flexDirection: "row",
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    minHeight: 104,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.resultCard,
  },
  filterButtonSelected: {
    backgroundColor: colors.primary,
  },
  filterButtonPressed: {
    opacity: 0.86,
  },
  filterIconBadge: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  filterIconBadgeSelected: {
    backgroundColor: colors.primaryPressed,
  },
  filterLabel: {
    minHeight: 32,
    textAlign: "center",
    fontWeight: "600",
  },
  filterCount: {
    minWidth: 24,
    minHeight: 24,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  filterCountSelected: {
    backgroundColor: colors.surface,
  },
  filterCountText: {
    fontWeight: "700",
  },
  emptyFilterCard: {
    gap: spacing.md,
  },
  resultsHero: {
    position: "relative",
    overflow: "hidden",
    gap: spacing.md,
    padding: spacing.xl,
    borderColor: colors.primaryPressed,
    borderRadius: 24,
    backgroundColor: colors.primaryPressed,
  },
  resultsHeroTopline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  resultsHeroCount: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  resultsHeroTitle: {
    maxWidth: 280,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  resultsHeroArea: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  mapHeading: {
    gap: spacing.xs,
  },
  mapLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: spacing.md,
    rowGap: spacing.xs,
  },
  mapLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
  mapLegendDot: {
    width: 9,
    height: 9,
    borderRadius: radii.full,
  },
});
