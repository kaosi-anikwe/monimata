// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type CSSTransitionProperties,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
  Text,
  cssEasing,
  easing,
  impactFeedback,
  motion,
  radius,
  space,
  useTheme,
} from "@/ui";

export type Side = "left" | "right";

type Props = {
  /** The top one first. Those after it wait underneath. */
  cards: readonly { key: string; content: ReactNode }[];
  /** What swiping right says; null when it says nothing, and won't go. */
  right: string | null;
  /** What swiping left says. */
  left: string;
  /** Sends a card off, for an answer given with a button. */
  leaving: { key: string; side: Side } | null;
  /** That card has gone to that side. It may not be the top one any more. */
  onGone: (key: string, side: Side) => void;
  /** The side the top card comes back from, when it was undone. */
  returning?: Side | null;
  /** Lean the top card each way, once, to show that it can be swiped. */
  teach?: boolean;
  onTaught?: () => void;
};

/** Share of the screen's width past which letting go sends the card off. */
const THRESHOLD = 0.3;
/** A flick this fast (points a second) sends it from any distance. */
const FLICK = 800;
/** How much a card gives when there's nothing to say yes to. */
const RESISTANCE = 0.15;
const TILT = 8;
const AWAY = { duration: motion.duration.base, easing: easing.out };
const BACK = { duration: 400, dampingRatio: 0.8 } as const;
/** Showing that a card can be swiped: how far it leans, and for how long. */
const LEAN = 0.24;
const HOLD = 500;
const SLOWLY = { duration: motion.duration.slow, easing: easing.inOut };
/** How far each card under the top one shows. */
const PEEK = 10;

/**
 * A deck to answer one card at a time: right for yes, left for later. The top
 * card follows the finger, says what letting go will do, and goes on with the
 * swipe; the next one comes forward. Everything a swipe does has a button
 * outside the deck, so this adds nothing for screen readers.
 */
export function Deck({
  cards,
  right,
  left,
  leaving,
  onGone,
  returning = null,
  teach = false,
  onTaught,
}: Props) {
  return (
    <View style={styles.deck}>
      {cards
        .slice(0, 3)
        .map((card, depth) => (
          <DeckCard
            key={card.key}
            depth={depth}
            right={right}
            left={left}
            leaving={leaving?.key === card.key ? leaving.side : null}
            onGone={(side) => onGone(card.key, side)}
            returning={depth === 0 ? returning : null}
            teach={depth === 0 && teach}
            onTaught={onTaught}
          >
            {card.content}
          </DeckCard>
        ))
        .reverse()}
    </View>
  );
}

function DeckCard({
  depth,
  right,
  left,
  leaving,
  onGone,
  returning,
  teach,
  onTaught,
  children,
}: {
  depth: number;
  right: string | null;
  left: string;
  leaving: Side | null;
  onGone: (side: Side) => void;
  returning: Side | null;
  teach: boolean;
  onTaught?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const away = (side: Side) => (side === "right" ? 1 : -1) * width * 1.2;
  // Where it starts: undone, it comes back the way it went.
  const x = useSharedValue(returning && !reduceMotion ? away(returning) : 0);
  const fade = useSharedValue(1);
  const armed = useSharedValue(false);
  const canGoRight = right !== null;

  useEffect(() => {
    if (returning && !reduceMotion) x.set(withTiming(0, AWAY));
    // Only as it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const gone = (done?: boolean) => {
      "worklet";
      if (done) scheduleOnRN(onGone, leaving);
    };
    if (reduceMotion) {
      fade.set(withTiming(0, { duration: motion.duration.fast }, gone));
    } else {
      x.set(withTiming(away(leaving), AWAY, gone));
    }
    // It leaves once: a new onGone, from a render meanwhile, isn't another.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  useEffect(() => {
    if (!teach) return;
    // The line above the deck says it without moving anything.
    if (!reduceMotion) {
      const lean = width * LEAN;
      const toLeft = [
        withTiming(-lean, SLOWLY),
        withDelay(HOLD, withSpring(0, BACK)),
      ];
      const toRight = [
        withTiming(lean, SLOWLY),
        withDelay(HOLD, withTiming(0, SLOWLY)),
      ];
      // A finger or a button takes over from it at any point.
      x.set(
        withDelay(
          HOLD,
          withSequence(...(canGoRight ? [...toRight, ...toLeft] : toLeft)),
        ),
      );
    }
    onTaught?.();
    // Once, for the card on top when the deck opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teach]);

  const pan = usePanGesture({
    enabled: depth === 0 && leaving === null,
    testID: depth === 0 ? "review-swipe" : undefined,
    // Sideways only: a long card scrolls up and down.
    activeOffsetX: [-14, 14],
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      "worklet";
      const held = event.translationX > 0 && !canGoRight;
      x.set(held ? event.translationX * RESISTANCE : event.translationX);
      const past = !held && Math.abs(event.translationX) > width * THRESHOLD;
      if (past !== armed.get()) {
        armed.set(past);
        if (past) scheduleOnRN(impactFeedback);
      }
    },
    onDeactivate: (event) => {
      "worklet";
      armed.set(false);
      const side: Side = x.get() > 0 ? "right" : "left";
      const sameWay = Math.sign(event.velocityX) === Math.sign(x.get());
      const flicked = sameWay && Math.abs(event.velocityX) > FLICK;
      const far = Math.abs(x.get()) > width * THRESHOLD;
      if ((far || flicked) && (side === "left" || canGoRight)) {
        x.set(
          withTiming(
            (side === "right" ? 1 : -1) * width * 1.2,
            AWAY,
            (done) => {
              if (done) scheduleOnRN(onGone, side);
            },
          ),
        );
      } else {
        x.set(withSpring(0, { ...BACK, velocity: event.velocityX }));
      }
    },
  });

  const moved = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [
      { translateX: x.get() },
      { rotate: `${reduceMotion ? 0 : (x.get() / width) * TILT}deg` },
    ],
  }));
  const yes = useAnimatedStyle(() => ({
    opacity: canGoRight
      ? interpolate(x.get(), [0, width * THRESHOLD], [0, 1], "clamp")
      : 0,
  }));
  const later = useAnimatedStyle(() => ({
    opacity: interpolate(-x.get(), [0, width * THRESHOLD], [0, 1], "clamp"),
  }));

  return (
    <Animated.View
      // One whose answer didn't go through comes back softly.
      entering={
        returning && !reduceMotion
          ? undefined
          : FadeIn.duration(motion.duration.base)
      }
      pointerEvents={depth === 0 ? "auto" : "none"}
      importantForAccessibility={depth === 0 ? "auto" : "no-hide-descendants"}
      accessibilityElementsHidden={depth !== 0}
      style={StyleSheet.absoluteFill}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            transformOrigin: "50% 100%",
            transform: [
              { translateY: depth * PEEK },
              { scale: 1 - depth * 0.05 },
            ],
          },
          comeForward,
        ]}
      >
        <GestureDetector gesture={pan}>
          <Animated.View
            style={[
              styles.fill,
              styles.card,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
              },
              moved,
            ]}
          >
            {children}
            {depth > 0 ? (
              // Only the edge of a waiting card shows: no scraps of its text.
              <View
                style={[
                  styles.edge,
                  { backgroundColor: colors.background.card },
                ]}
              />
            ) : null}
            <Said label={right ?? ""} style={[styles.onLeft, yes]} accent />
            <Said label={left} style={[styles.onRight, later]} />
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}

/** What letting go will say, on the side the card is leaving. */
function Said({
  label,
  accent = false,
  style,
}: {
  label: string;
  accent?: boolean;
  style: React.ComponentProps<typeof Animated.View>["style"];
}) {
  const { colors } = useTheme();
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.said,
        {
          backgroundColor: accent
            ? colors.accent.lime
            : colors.background.inverse,
        },
        style,
      ]}
    >
      <Text variant="labelLarge" tone={accent ? "onAccent" : "onInverse"}>
        {label}
      </Text>
    </Animated.View>
  );
}

const comeForward: CSSTransitionProperties = {
  transitionProperty: "transform",
  transitionDuration: motion.duration.base,
  transitionTimingFunction: cssEasing.out,
};

const styles = StyleSheet.create({
  deck: { flex: 1 },
  fill: { flex: 1 },
  card: {
    borderWidth: 1,
    borderRadius: radius.xl,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  edge: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: space[8],
  },
  said: {
    position: "absolute",
    // Clear of the name and amount, which are what's being answered about.
    bottom: space[4],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radius.full,
  },
  onLeft: { left: space[4] },
  onRight: { right: space[4] },
});
