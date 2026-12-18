import { StyleSheet, View } from "react-native";

import { Action, AppIcon } from "../components";
import { ParkingResultCard } from "../home/ParkingResultCard";
import type { ParkingOption } from "../home/fixtures";
import { colors, spacing } from "../theme";

interface CopilotRecommendationCardProps {
  option: ParkingOption;
  rank: number;
  routeSelected: boolean;
  savingLocation: boolean;
  canSaveLocation: boolean;
  compact?: boolean;
  onOpenDetail: () => void;
  onShowRoute: () => void;
  onSaveLocation: () => void;
}

export function CopilotRecommendationCard({
  option,
  rank,
  routeSelected,
  savingLocation,
  canSaveLocation,
  compact = true,
  onOpenDetail,
  onShowRoute,
  onSaveLocation,
}: CopilotRecommendationCardProps) {
  const canShowRoute =
    option.dataSource === "google_places" ||
    option.dataSource === "verified_catalog";

  return (
    <View style={styles.group}>
      <ParkingResultCard
        option={option}
        rank={rank}
        onPress={onOpenDetail}
        compact={compact}
      />
      {canShowRoute ? (
        <Action
          label={
            routeSelected
              ? "Ver ruta marcada en el mapa"
              : "Ver ruta en el mapa"
          }
          icon={<AppIcon name="pin" color={colors.onPrimary} />}
          onPress={onShowRoute}
        />
      ) : null}
      {canSaveLocation ? (
        <Action
          label={savingLocation ? "Guardando ubicación…" : "Dejé el auto acá"}
          icon={<AppIcon name="pin" color={colors.primary} />}
          variant="secondary"
          disabled={savingLocation}
          onPress={onSaveLocation}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { width: "100%", gap: spacing.xs },
});
