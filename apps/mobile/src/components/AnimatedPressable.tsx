import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable } from "react-native";
import type { PressableProps, PressableStateCallbackType } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";

const NativeAnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface AnimatedPressableProps extends PressableProps {
  pressScale?: number;
}

export function AnimatedPressable({
  pressScale = 0.985,
  onPressIn,
  onPressOut,
  style,
  ...props
}: AnimatedPressableProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const animateScale = (toValue: number) => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    Animated.timing(scale, {
      toValue,
      duration: toValue === 1 ? 180 : 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const resolveStyle = (
    state: PressableStateCallbackType,
  ): StyleProp<ViewStyle> =>
    typeof style === "function" ? style(state) : style;

  return (
    <NativeAnimatedPressable
      {...props}
      onPressIn={(event) => {
        animateScale(pressScale);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateScale(1);
        onPressOut?.(event);
      }}
      style={(state) => [resolveStyle(state), { transform: [{ scale }] }]}
    />
  );
}
