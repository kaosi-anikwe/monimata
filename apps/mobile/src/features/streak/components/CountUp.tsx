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
  withTiming,
} from "react-native-reanimated";

import { easing, motion, space, Text, type TextProps } from "@/ui";

/** The day before's number rolls up and away as today's takes its place. */
export function CountUp({
  to,
  rolls,
  ...text
}: { to: number; rolls: boolean } & Omit<TextProps, "children">) {
  const moves = !useReducedMotion() && rolls;
  const turned = useSharedValue(moves ? 0 : 1);
  useEffect(() => {
    if (!moves) return;
    turned.set(
      withDelay(
        WAIT,
        withTiming(1, { duration: motion.duration.slow, easing: easing.out }),
      ),
    );
  }, [turned, moves]);
  const before = useAnimatedStyle(() => ({
    opacity: 1 - turned.get(),
    transform: [
      { translateY: `${interpolate(turned.get(), [0, 1], [0, -60])}%` },
    ],
  }));
  const now = useAnimatedStyle(() => ({
    opacity: turned.get(),
    transform: [
      { translateY: `${interpolate(turned.get(), [0, 1], [60, 0])}%` },
    ],
  }));
  return (
    <View>
      {moves ? (
        <Animated.View
          style={[styles.before, before]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Text {...text} numberOfLines={1}>
            {to - 1}
          </Text>
        </Animated.View>
      ) : null}
      <Animated.View style={now}>
        <Text {...text}>{to}</Text>
      </Animated.View>
    </View>
  );
}

/** Once the flame has caught. */
const WAIT = 350;

const styles = StyleSheet.create({
  // Wider than today's number, which can be the narrower one (30 after 29).
  before: {
    position: "absolute",
    top: 0,
    left: -space[12],
    right: -space[12],
    alignItems: "center",
  },
});
