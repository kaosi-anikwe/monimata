// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * How the intro art comes alive. Every part of an illustration enters on its
 * own (a spring from somewhere off its mark), then idles on a loop: cards and
 * chips bob, rings breathe, dots twinkle. A slide plays its entrance the
 * first time it is shown, and idles only while it is the current slide.
 *
 * Entrances are a spring on one shared value per part; idles are Reanimated
 * CSS keyframe loops on an inner view, so neither needs JavaScript per frame
 * and the two never fight. Only transform and opacity move.
 */
import { createContext, use, useEffect, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type CSSAnimationKeyframes,
} from "react-native-reanimated";

import { springs } from "../stage/poses";

export type SlideMotion = {
  /** The slide has been shown: play its entrance. */
  play: boolean;
  /** The slide is the current one: run its idle loops. */
  active: boolean;
  /** When the slide's entrance starts, after `play`. */
  delay: number;
};

const SlideMotionContext = createContext<SlideMotion>({
  play: true,
  active: true,
  delay: 0,
});

export const SlideMotionProvider = SlideMotionContext;

/** Where a part comes from: offsets from its mark, which it springs back to. */
export type From = {
  x?: number;
  y?: number;
  scale?: number;
  rotate?: number;
};

export type Idle =
  /** Up and down with a slight tilt: cards, chips, coins. */
  | {
      kind: "bob";
      travel: number;
      tilt?: number;
      period: number;
      offset?: number;
    }
  /** A slow swell: rings, glows. */
  | { kind: "breathe"; scale: number; period: number; offset?: number }
  /** A small shimmer: dots. */
  | { kind: "twinkle"; period: number; offset?: number };

/** A spring that lands with a bounce, for parts arriving. */
const ARRIVE = springs.bounce;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** The entrance: 0 is the `from` pose, 1 is the mark (springs past it). */
function useEntrance(
  at: number,
  spring: { duration: number; dampingRatio: number } = ARRIVE,
) {
  const { play, delay } = use(SlideMotionContext);
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const start = delay + at;
  const { duration, dampingRatio } = spring;
  useEffect(() => {
    if (!play) return;
    progress.set(
      withDelay(
        reduced ? 0 : start,
        reduced
          ? withTiming(1, { duration: 200 })
          : withSpring(1, { duration, dampingRatio }),
      ),
    );
  }, [play, start, reduced, duration, dampingRatio, progress]);
  return { progress, reduced };
}

function useEnterStyle(
  at: number,
  from: From,
  spring?: { duration: number; dampingRatio: number },
) {
  const { progress, reduced } = useEntrance(at, spring);
  const { x = 0, y = 0, scale = 1, rotate = 0 } = from;
  return useAnimatedStyle(() => {
    const p = progress.get();
    const left = 1 - p; // negative past the mark: the overshoot
    if (reduced) return { opacity: p };
    return {
      opacity: Math.min(1, Math.max(0, p * 2.5)),
      transform: [
        { translateX: x * left },
        { translateY: y * left },
        { rotate: `${rotate * left}deg` },
        { scale: 1 + (scale - 1) * left },
      ],
    };
  });
}

function idleStyle(idle: Idle | undefined, running: boolean): ViewStyle | null {
  if (!idle || !running) return null;
  let keyframes: CSSAnimationKeyframes<ViewStyle>;
  switch (idle.kind) {
    case "bob":
      keyframes = {
        from: { transform: [{ translateY: 0 }, { rotate: "0deg" }] },
        to: {
          transform: [
            { translateY: -idle.travel },
            { rotate: `${idle.tilt ?? 0}deg` },
          ],
        },
      };
      break;
    case "breathe":
      keyframes = {
        from: { transform: [{ scale: 1 }] },
        to: { transform: [{ scale: idle.scale }] },
      };
      break;
    case "twinkle":
      keyframes = {
        from: { opacity: 1, transform: [{ scale: 1 }] },
        to: { opacity: 0.45, transform: [{ scale: 0.7 }] },
      };
      break;
  }
  return {
    animationName: keyframes,
    animationDuration: idle.period,
    animationDelay: idle.offset ?? 0,
    animationIterationCount: "infinite",
    animationDirection: "alternate",
    animationTimingFunction: "ease-in-out",
  } as ViewStyle;
}

function useIdle(idle: Idle | undefined) {
  const { active } = use(SlideMotionContext);
  const reduced = useReducedMotion();
  return idleStyle(idle, active && !reduced);
}

/**
 * A Piece is centred on its point by a box this size around it: larger than
 * any piece, so the piece is laid out at its own size. (A zero-size anchor
 * collapses a fit-content child to zero, which breaks percentage centring.)
 */
const ANCHOR = 600;

/**
 * A part placed by its centre (`x`, `y` on the art board), turned by
 * `rotate`, like Figma's rotated frames. It enters from `from` at `at` ms
 * into the slide's entrance, then idles.
 */
export function Piece({
  x,
  y,
  rotate = 0,
  at,
  from,
  spring,
  idle,
  children,
}: {
  x: number;
  y: number;
  rotate?: number;
  at: number;
  from: From;
  spring?: { duration: number; dampingRatio: number };
  idle?: Idle;
  children: ReactNode;
}) {
  const enter = useEnterStyle(at, from, spring);
  const loop = useIdle(idle);
  return (
    <View
      style={[styles.anchor, { left: x - ANCHOR / 2, top: y - ANCHOR / 2 }]}
    >
      <Animated.View style={enter}>
        <Animated.View style={loop}>
          <View style={{ transform: [{ rotate: `${rotate}deg` }] }}>
            {children}
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** In-flow: its children spring into the place they already have. */
export function Enter({
  at,
  from,
  spring,
  children,
}: {
  at: number;
  from: From;
  spring?: { duration: number; dampingRatio: number };
  children: ReactNode;
}) {
  const enter = useEnterStyle(at, from, spring);
  return <Animated.View style={enter}>{children}</Animated.View>;
}

/** A part placed by its box (`style` positions it), entering and idling. */
export function Box({
  style,
  at,
  from,
  spring,
  idle,
  children,
}: {
  style: StyleProp<ViewStyle>;
  at: number;
  from: From;
  spring?: { duration: number; dampingRatio: number };
  idle?: Idle;
  children?: ReactNode;
}) {
  const enter = useEnterStyle(at, from, spring);
  const loop = useIdle(idle);
  return (
    <Animated.View style={[styles.abs, style, enter]}>
      <Animated.View style={[styles.fill, loop]}>{children}</Animated.View>
    </Animated.View>
  );
}

/** Fades in, without moving: hazes and shadows. */
export function FadeIn({
  style,
  at,
  duration = 500,
  idle,
  children,
}: {
  style: StyleProp<ViewStyle>;
  at: number;
  duration?: number;
  idle?: Idle;
  children?: ReactNode;
}) {
  const { play, delay } = use(SlideMotionContext);
  const opacity = useSharedValue(0);
  const start = delay + at;
  useEffect(() => {
    if (play) {
      opacity.set(
        withDelay(start, withTiming(1, { duration, easing: EASE_OUT })),
      );
    }
  }, [play, start, duration, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const loop = useIdle(idle);
  return (
    <Animated.View style={[styles.abs, style, fade]}>
      <Animated.View style={[styles.fill, loop]}>{children}</Animated.View>
    </Animated.View>
  );
}

/**
 * Reveals its content left to right, as if drawn: the frame slides in from
 * the left while the content slides the other way, so it stays put and only
 * the edge moves. Transforms only, no redraw.
 */
export function Wipe({
  x,
  y,
  width,
  height,
  at,
  duration,
  children,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  at: number;
  duration: number;
  children: ReactNode;
}) {
  const { play, delay } = use(SlideMotionContext);
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const start = delay + at;
  useEffect(() => {
    if (play) {
      progress.set(
        withDelay(
          reduced ? 0 : start,
          withTiming(1, {
            duration: reduced ? 200 : duration,
            easing: EASE_OUT,
          }),
        ),
      );
    }
  }, [play, start, duration, reduced, progress]);
  const frame = useAnimatedStyle(() =>
    reduced
      ? { opacity: progress.get() }
      : { transform: [{ translateX: -width * (1 - progress.get()) }] },
  );
  const content = useAnimatedStyle(() =>
    reduced
      ? {}
      : { transform: [{ translateX: width * (1 - progress.get()) }] },
  );
  return (
    <Animated.View
      style={[
        styles.abs,
        styles.clip,
        { left: x, top: y, width, height },
        frame,
      ]}
    >
      <Animated.View style={content}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  fill: { flex: 1 },
  clip: { overflow: "hidden" },
  // Zero-size, so the part keeps its own size and centres on the point.
  anchor: {
    position: "absolute",
    width: ANCHOR,
    height: ANCHOR,
    alignItems: "center",
    justifyContent: "center",
  },
});
