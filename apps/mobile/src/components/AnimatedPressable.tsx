import { useRef } from "react";
import { Animated, Pressable } from "react-native";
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

  const animateScale = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      speed: 28,
      bounciness: 4,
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
