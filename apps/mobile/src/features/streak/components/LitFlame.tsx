// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { easing, radius, useTheme } from "@/ui";

import { Flame } from "./Flame";

/**
 * The flame catching: it springs up, glows once and throws sparks, then
 * flickers for a while. `grand`, for a milestone, throws more, and further.
 */
export function LitFlame({
  size,
  grand = false,
}: {
  size: number;
  grand?: boolean;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const caught = useSharedValue(reduced ? 1 : 0.7);
  const thrown = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    caught.set(withSpring(1, { duration: 550, dampingRatio: 0.5 }));
    thrown.set(
      withDelay(
        80,
        withTiming(1, { duration: grand ? 1500 : 1100, easing: easing.out }),
      ),
    );
  }, [caught, thrown, reduced, grand]);

  const flame = useAnimatedStyle(() => ({
    transform: [{ scale: caught.get() }],
  }));
  const glow = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - thrown.get()),
    transform: [{ scale: interpolate(thrown.get(), [0, 1], [0.6, 1.9]) }],
  }));
  const sparks = grand ? [...SPARKS, ...MORE] : SPARKS;
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.glow,
          { backgroundColor: colors.streak.glow },
          glow,
        ]}
      />
      {sparks.map((spark, i) => (
        <SparkDot
          key={i}
          spark={spark}
          reach={size * (grand ? 1.25 : 1)}
          size={Math.max(3, size * spark.size)}
          color={
            colors.streak.sparks[i % colors.streak.sparks.length] ??
            colors.streak.glow
          }
          thrown={thrown}
        />
      ))}
      <Animated.View style={[styles.rooted, flame]}>
        <Flame size={size} flickers />
      </Animated.View>
    </View>
  );
}

/** Where a spark ends, from the middle of the flame, in flames. */
type Spark = { x: number; y: number; size: number };

const SPARKS: readonly Spark[] = [
  { x: -0.72, y: -0.42, size: 0.07 },
  { x: 0.78, y: -0.5, size: 0.06 },
  { x: -0.34, y: -0.86, size: 0.05 },
  { x: 0.4, y: -0.92, size: 0.07 },
  { x: -0.94, y: 0.06, size: 0.05 },
  { x: 0.98, y: 0.02, size: 0.05 },
  { x: 0.06, y: -1.06, size: 0.045 },
];
const MORE: readonly Spark[] = [
  { x: -0.6, y: -0.98, size: 0.06 },
  { x: 0.68, y: -1.02, size: 0.05 },
  { x: -1.18, y: -0.4, size: 0.06 },
  { x: 1.22, y: -0.46, size: 0.07 },
  { x: -0.86, y: 0.42, size: 0.05 },
  { x: 0.88, y: 0.4, size: 0.05 },
  { x: -0.16, y: -1.3, size: 0.06 },
  { x: 0.26, y: -1.24, size: 0.05 },
];

function SparkDot({
  spark,
  reach,
  size,
  color,
  thrown,
}: {
  spark: Spark;
  reach: number;
  size: number;
  color: string;
  thrown: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const t = thrown.get();
    return {
      // Hidden behind the flame at first, and gone by the time it lands.
      opacity: t < 0.5 ? 1 : 2 * (1 - t),
      transform: [
        { translateX: spark.x * reach * t },
        // It falls back a little as it slows.
        { translateY: spark.y * reach * t + 0.16 * reach * t * t },
        { scale: 1 - 0.5 * t },
      ],
    };
  });
  return (
    <View style={[StyleSheet.absoluteFill, styles.middle]}>
      <Animated.View
        style={[
          styles.glow,
          { width: size, height: size, backgroundColor: color },
          style,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { borderRadius: radius.full },
  middle: { alignItems: "center", justifyContent: "center" },
  rooted: { transformOrigin: "50% 100%" },
});
