import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Action, AppText, Screen, Surface, TextField } from "../components";
import { destinations, parkingOptions } from "../home/fixtures";
import type { Destination, ParkingOption } from "../home/fixtures";
import { ParkingResultCard } from "../home/ParkingResultCard";
import { searchParking } from "../home/search";
import { spacing } from "../theme";

export function HomeScreen() {
  const [query, setQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [results, setResults] = useState<readonly ParkingOption[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  const runSearch = (destinationQuery: string) => {
    setQuery(destinationQuery);
    setSearchedQuery(destinationQuery.trim());
    setResults(searchParking(destinationQuery, destinations, parkingOptions));
    setHasSearched(true);
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setHasSearched(false);
    setResults([]);
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.introduction}>
        <AppText variant="display">Find parking near your destination</AppText>
        <AppText color="muted">
          Explore deterministic demo options. Distances, addresses, and supply
          details are fictitious and do not reflect live availability or
          pricing.
        </AppText>
      </View>

      <Surface>
        <TextField
          accessibilityHint="Enter an area or choose a suggested destination"
          autoCapitalize="words"
          label="Destination"
          onChangeText={handleQueryChange}
          onSubmitEditing={() => runSearch(query)}
          placeholder="Try Plaza Italia"
          returnKeyType="search"
          value={query}
        />
        <Action
          accessibilityHint="Searches the local demo parking options"
          label="Search parking"
          onPress={() => runSearch(query)}
        />
      </Surface>

      <View style={styles.section}>
        <AppText variant="title">Suggested destinations</AppText>
        <AppText color="muted" variant="caption">
          Choose a suggestion to search immediately.
        </AppText>
        <View style={styles.suggestions}>
          {destinations.map((destination) => (
            <DestinationSuggestion
              destination={destination}
              key={destination.id}
              onSelect={runSearch}
            />
          ))}
        </View>
      </View>

      <View accessibilityLiveRegion="polite" style={styles.section}>
        <AppText variant="title">
          {hasSearched && results.length > 0
            ? `${results.length} ranked ${results.length === 1 ? "option" : "options"}`
            : "Parking options"}
        </AppText>

        {hasSearched ? (
          results.length > 0 ? (
            <View style={styles.results}>
              {results.map((option, index) => (
                <ParkingResultCard
                  key={option.id}
                  option={option}
                  rank={index + 1}
                />
              ))}
            </View>
          ) : (
            <Surface accessibilityRole="summary">
              <AppText variant="bodyStrong">No demo options found</AppText>
              <AppText color="muted">
                {searchedQuery
                  ? `No fictitious parking options match “${searchedQuery}”. Try a suggested destination.`
                  : "Enter a destination or choose a suggestion to see local demo options."}
              </AppText>
            </Surface>
          )
        ) : (
          <AppText color="muted">
            Search to compare private demo supply with traditional and street
            guidance. Result cards are read-only.
          </AppText>
        )}
      </View>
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
    <Action
      accessibilityHint={`Search demo parking options near ${destination.name}, ${destination.area}`}
      label={`${destination.name} · ${destination.area}`}
      onPress={() => onSelect(destination.name)}
      variant="secondary"
    />
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xxl,
    paddingBottom: spacing.xxxl,
  },
  introduction: {
    gap: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  suggestions: {
    gap: spacing.sm,
  },
  results: {
    gap: spacing.lg,
  },
});
