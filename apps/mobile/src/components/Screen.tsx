import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type {
  ScrollViewProps,
  StyleProp,
  ViewProps,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, spacing } from "../theme";

interface ScreenBaseProps {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

type StaticScreenProps = ScreenBaseProps &
  Omit<ViewProps, "children" | "style"> & {
    scrollable?: false;
  };

type ScrollableScreenProps = ScreenBaseProps &
  Omit<ScrollViewProps, "children" | "contentContainerStyle" | "style"> & {
    scrollable: true;
  };

export type ScreenProps = StaticScreenProps | ScrollableScreenProps;

export function Screen(props: ScreenProps) {
  const { children, contentStyle, scrollable, ...rest } = props;

  if (scrollable) {
    return (
      <SafeAreaView edges={["right", "bottom", "left"]} style={styles.safeArea}>
        <ScrollView
          {...(rest as Omit<
            ScrollableScreenProps,
            keyof ScreenBaseProps | "scrollable"
          >)}
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          style={styles.fill}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["right", "bottom", "left"]} style={styles.safeArea}>
      <View
        {...(rest as Omit<
          StaticScreenProps,
          keyof ScreenBaseProps | "scrollable"
        >)}
        style={[styles.content, styles.fill, contentStyle]}
      >
        {children}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  fill: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
});
