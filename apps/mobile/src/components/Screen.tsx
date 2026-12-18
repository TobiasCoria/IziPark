import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type {
  ScrollViewProps,
  StyleProp,
  ViewProps,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, radii, spacing } from "../theme";
import { AppText } from "./AppText";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

interface ScreenBaseProps {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  scrollToEndKey?: string | number;
  onScrollViewReady?: (scrollView: ScrollView | null) => void;
  fullBleed?: boolean;
  decorativeBackdrop?: boolean;
}

type StaticScreenProps = ScreenBaseProps &
  Omit<ViewProps, "children" | "style"> & {
    scrollable?: false;
  };

type ScrollableScreenProps = ScreenBaseProps &
  Omit<
    ScrollViewProps,
    "children" | "contentContainerStyle" | "style" | "ref"
  > & {
    scrollable: true;
  };

export type ScreenProps = StaticScreenProps | ScrollableScreenProps;

export function Screen(props: ScreenProps) {
  const { darkMode } = useAppExperience();
  const screenColors = darkMode ? darkColors : colors;
  const {
    children,
    contentStyle,
    footer,
    scrollable,
    scrollToEndKey,
    onScrollViewReady,
    fullBleed = false,
    decorativeBackdrop = true,
    ...rest
  } = props;
  const safeAreaEdges = fullBleed
    ? (["right", "left"] as const)
    : (["right", "bottom", "left"] as const);
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    if (!scrollable || scrollToEndKey === undefined) return;
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollable, scrollToEndKey]);

  if (scrollable) {
    return (
      <SafeAreaView
        edges={safeAreaEdges}
        style={[styles.safeArea, { backgroundColor: screenColors.background }]}
      >
        {decorativeBackdrop ? <CityBackdrop darkMode={darkMode} /> : null}
        <View style={styles.fill}>
          <ScrollView
            ref={(node) => {
              scrollRef.current = node;
              onScrollViewReady?.(node);
            }}
            {...(rest as Omit<
              ScrollableScreenProps,
              keyof ScreenBaseProps | "scrollable"
            >)}
            contentContainerStyle={[
              styles.content,
              !fullBleed && styles.contentConstrained,
              contentStyle,
            ]}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews={false}
            style={styles.fill}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View
              style={[
                styles.footer,
                {
                  backgroundColor: screenColors.background,
                  borderTopColor: screenColors.border,
                },
              ]}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={safeAreaEdges}
      style={[styles.safeArea, { backgroundColor: screenColors.background }]}
    >
      {decorativeBackdrop ? <CityBackdrop darkMode={darkMode} /> : null}
      <View
        {...(rest as Omit<
          StaticScreenProps,
          keyof ScreenBaseProps | "scrollable"
        >)}
        style={[
          styles.content,
          !fullBleed && styles.contentConstrained,
          styles.fill,
          contentStyle,
        ]}
      >
        {children}
        {footer}
      </View>
    </SafeAreaView>
  );
}

function CityBackdrop({ darkMode }: { darkMode: boolean }) {
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={[styles.backdrop, darkMode && styles.backdropDark]}
    >
      <View style={styles.cityGrid}>
        <View style={[styles.block, styles.blockOne]} />
        <View style={[styles.block, styles.blockTwo]} />
        <View style={[styles.block, styles.blockThree]} />
        <View style={[styles.block, styles.blockFour]} />
        <View style={styles.streetVertical} />
        <View style={styles.streetHorizontal} />
        <View style={styles.streetDiagonal} />
        <View style={styles.routeLine} />
        <View style={[styles.car, styles.carOne]}>
          <View style={styles.carBody} />
          <View style={styles.carRoof} />
          <View style={styles.carWindow} />
          <View style={[styles.carWheel, styles.carWheelFrontLeft]} />
          <View style={[styles.carWheel, styles.carWheelFrontRight]} />
          <View style={[styles.carWheel, styles.carWheelBackLeft]} />
          <View style={[styles.carWheel, styles.carWheelBackRight]} />
        </View>
        <View style={[styles.car, styles.carTwo]}>
          <View style={styles.carBody} />
          <View style={styles.carRoof} />
          <View style={styles.carWindow} />
          <View style={[styles.carWheel, styles.carWheelFrontLeft]} />
          <View style={[styles.carWheel, styles.carWheelFrontRight]} />
          <View style={[styles.carWheel, styles.carWheelBackLeft]} />
          <View style={[styles.carWheel, styles.carWheelBackRight]} />
        </View>
        <View style={[styles.parkingSign, styles.parkingSignOne]}>
          <AppText color="primary" variant="label" style={styles.parkingLetter}>
            P
          </AppText>
        </View>
        <View style={styles.routeMarker}>
          <View style={styles.routeMarkerCenter} />
        </View>
      </View>
      <View style={styles.lowerGrid}>
        <View style={[styles.block, styles.lowerBlockOne]} />
        <View style={[styles.block, styles.lowerBlockTwo]} />
        <View style={styles.lowerStreetVertical} />
        <View style={styles.lowerStreetHorizontal} />
        <View style={[styles.car, styles.lowerCar]}>
          <View style={styles.carBody} />
          <View style={styles.carRoof} />
          <View style={styles.carWindow} />
          <View style={[styles.carWheel, styles.carWheelFrontLeft]} />
          <View style={[styles.carWheel, styles.carWheelFrontRight]} />
          <View style={[styles.carWheel, styles.carWheelBackLeft]} />
          <View style={[styles.carWheel, styles.carWheelBackRight]} />
        </View>
        <View style={[styles.parkingSign, styles.parkingSignTwo]}>
          <AppText color="primary" variant="label" style={styles.parkingLetter}>
            P
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    position: "relative",
    backgroundColor: colors.background,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
  backdropDark: { opacity: 0.14 },
  cityGrid: {
    position: "absolute",
    top: 120,
    right: -44,
    width: 220,
    height: 250,
    opacity: 0.07,
  },
  block: {
    position: "absolute",
    borderWidth: 1,
    borderColor: colors.backgroundLine,
    borderRadius: 6,
    backgroundColor: colors.backgroundBlock,
  },
  blockOne: {
    top: 12,
    left: 12,
    width: 66,
    height: 54,
  },
  blockTwo: {
    top: 12,
    right: 8,
    width: 82,
    height: 54,
  },
  blockThree: {
    bottom: 16,
    left: 12,
    width: 84,
    height: 72,
  },
  blockFour: {
    right: 8,
    bottom: 16,
    width: 68,
    height: 72,
  },
  streetVertical: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 91,
    width: 8,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.backgroundLine,
    backgroundColor: colors.backgroundRoad,
  },
  streetHorizontal: {
    position: "absolute",
    top: 80,
    left: 0,
    right: 0,
    height: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.backgroundLine,
    backgroundColor: colors.backgroundRoad,
  },
  streetDiagonal: {
    position: "absolute",
    top: -45,
    right: 54,
    width: 7,
    height: 340,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.backgroundLine,
    backgroundColor: colors.backgroundRoad,
    transform: [{ rotate: "28deg" }],
  },
  routeLine: {
    position: "absolute",
    top: 103,
    left: 57,
    width: 75,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.primary,
    opacity: 0.45,
    transform: [{ rotate: "-32deg" }],
  },
  routeMarker: {
    position: "absolute",
    top: 91,
    left: 43,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.accentMuted,
    borderRadius: radii.full,
    backgroundColor: colors.accentStrong,
    opacity: 0.6,
  },
  routeMarkerCenter: {
    width: 6,
    height: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  car: {
    position: "absolute",
    width: 42,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.8,
  },
  carOne: {
    top: 115,
    left: 112,
    transform: [{ rotate: "-18deg" }],
  },
  carTwo: {
    top: 176,
    right: 37,
    transform: [{ rotate: "74deg" }],
  },
  carBody: {
    position: "absolute",
    width: 42,
    height: 18,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: 8,
    backgroundColor: colors.primaryMuted,
  },
  carRoof: {
    position: "absolute",
    width: 24,
    height: 13,
    borderWidth: 1,
    borderColor: colors.resultCardBorder,
    borderRadius: 5,
    backgroundColor: colors.infoMuted,
  },
  carWindow: {
    position: "absolute",
    top: 6,
    width: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.surface,
  },
  carWheel: {
    position: "absolute",
    width: 5,
    height: 6,
    borderRadius: 2,
    backgroundColor: colors.textMuted,
  },
  carWheelFrontLeft: {
    top: 0,
    left: 8,
  },
  carWheelFrontRight: {
    top: 0,
    right: 8,
  },
  carWheelBackLeft: {
    bottom: 0,
    left: 8,
  },
  carWheelBackRight: {
    bottom: 0,
    right: 8,
  },
  parkingSign: {
    position: "absolute",
    width: 27,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.mapDestination,
    borderRadius: 6,
    backgroundColor: colors.infoMuted,
    opacity: 0.85,
  },
  parkingSignOne: {
    top: 28,
    left: 42,
  },
  parkingSignTwo: {
    right: 28,
    bottom: 26,
  },
  parkingLetter: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: "800",
  },
  lowerGrid: {
    position: "absolute",
    bottom: 12,
    left: -126,
    width: 220,
    height: 190,
    opacity: 0.12,
  },
  lowerBlockOne: {
    top: 12,
    left: 10,
    width: 82,
    height: 54,
  },
  lowerBlockTwo: {
    right: 8,
    bottom: 12,
    width: 86,
    height: 74,
  },
  lowerStreetVertical: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 104,
    width: 8,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.backgroundLine,
    backgroundColor: colors.backgroundRoad,
  },
  lowerStreetHorizontal: {
    position: "absolute",
    top: 80,
    left: 0,
    right: 0,
    height: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.backgroundLine,
    backgroundColor: colors.backgroundRoad,
  },
  lowerCar: {
    top: 103,
    right: 42,
    transform: [{ rotate: "-8deg" }],
  },
  fill: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.xl,
  },
  contentConstrained: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
});
