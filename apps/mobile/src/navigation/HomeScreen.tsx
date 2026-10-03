import { View } from "react-native";

import { AppText, Screen, Surface } from "../components";
import { spacing } from "../theme";

export function HomeScreen() {
  return (
    <Screen>
      <View style={{ gap: spacing.xl }}>
        <AppText variant="display">EasyPark</AppText>
        <Surface>
          <AppText variant="title">Mobile foundation ready</AppText>
          <AppText color="muted">
            This typed Home route is ready for the first destination-search
            slice.
          </AppText>
        </Surface>
      </View>
    </Screen>
  );
}
