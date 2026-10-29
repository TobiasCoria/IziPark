import { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import type { ReactNode } from "react";

interface EntranceProps {
  children: ReactNode;
  delay?: number;
}

export function Entrance({ children, delay = 0 }: EntranceProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const offset = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(offset, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }, delay);

    return () => clearTimeout(timer);
  }, [delay, offset, opacity]);

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity, transform: [{ translateY: offset }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
});
