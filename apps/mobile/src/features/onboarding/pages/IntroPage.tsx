// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The intro (Figma I3-1 to I3-4): four slides over the stage's bottom panel.
 *
 * One shared value, `position` (0 to 3), drives everything. A horizontal pan
 * moves it with the finger; on release it springs to the nearest slide,
 * keeping the fling's velocity. Each slide's art moves with the page and its
 * text lags behind (parallax). The pager bars grow and darken as their slide
 * comes in. React state changes only when a slide lands: for Continue, Skip,
 * the screen reader, and to start a slide's art (../intro/motion) the first
 * time it's shown.
 */
import * as Haptics from "expo-haptics";
import { useEffect, useState, type ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { Button, layout, radius, sizes, space, Text, useTheme } from "@/ui";

import { PageHeading } from "../components/PageHeading";
import {
  AccountsArt,
  ART,
  ArtBoard,
  GrowthArt,
  JobsArt,
  TargetsArt,
} from "../intro/art";
import { SlideMotionProvider, type SlideMotion } from "../intro/motion";
import { Rise, usePageMotion } from "../stage/enter";
import { fit, introPanelTop, springs, type Frame } from "../stage/poses";
import { useStagePanelLift } from "../stage/Stage";

type Slide = { art: ComponentType; title: string; body: string };

export const slides: readonly Slide[] = [
  {
    art: JobsArt,
    title: "Every naira gets a job to do",
    body: "Assign your money to bills, food and fun before you spend it.",
  },
  {
    art: AccountsArt,
    title: "All your money in one place",
    body: "Track your bank accounts and cash together.",
  },
  {
    art: TargetsArt,
    title: "Targets keep your bills on track",
    body: "See what is funded and what still needs money.",
  },
  {
    art: GrowthArt,
    title: "Watch your money grow",
    body: "Spending, net worth and age of money at a glance.",
  },
];

const LAST = slides.length - 1;
/** A finger's swipe settles like a sheet: quick, without overshoot. */
const SWIPE = { duration: 450, dampingRatio: 0.9 } as const;
/** The text's speed against the page's (the art moves at 1). */
const TEXT_PARALLAX = 0.6;

export function IntroPage({
  frame,
  onFinish,
}: {
  frame: Frame;
  /** Opens the questionnaire. */
  onFinish?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  /** The furthest slide shown: each slide's art plays in once. */
  const [reached, setReached] = useState(0);
  const { baseDelay } = usePageMotion();
  const position = useSharedValue(0);
  const start = useSharedValue(0);
  const width = frame.width;

  const animateTo = (target: number, velocity = 0) => {
    "worklet";
    position.set(
      reduced
        ? withTiming(target, { duration: 200 })
        : withSpring(target, { ...SWIPE, velocity }),
    );
  };

  const land = (target: number) => {
    setIndex(target);
    setReached((r) => Math.max(r, target));
  };

  /** A swipe that lands on another slide ticks, like a detent. */
  const landFromSwipe = (target: number, from: number) => {
    if (target !== from) void Haptics.selectionAsync();
    land(target);
  };

  /** Continue, and the screen reader's swipe up and down. */
  const show = (target: number) => {
    animateTo(target);
    land(target);
  };

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-16, 16],
    onBegin: () => {
      "worklet";
      start.set(position.get());
    },
    onUpdate: (event) => {
      "worklet";
      const raw = start.get() - event.translationX / width;
      // Past the first or last slide the page resists, like a rubber band.
      const over = raw < 0 ? raw : raw > LAST ? raw - LAST : 0;
      position.set(raw - over + over * 0.3);
    },
    onDeactivate: (event) => {
      "worklet";
      const velocity = -event.velocityX / width;
      const from = Math.round(start.get());
      // A flick is enough; otherwise the page goes where it's left, and
      // never more than one slide from where the swipe started.
      const projected = Math.round(position.get() + velocity * 0.18);
      const target = Math.min(
        LAST,
        Math.max(0, from - 1, Math.min(from + 1, projected)),
      );
      animateTo(target, velocity);
      scheduleOnRN(landFromSwipe, target, from);
    },
  });

  const next = () => {
    if (index < LAST) show(index + 1);
    else onFinish?.();
  };

  // Large text can make a slide's copy taller than the room the design
  // leaves between the panel's edge and Continue; then the panel, and the
  // art and copy with it, rise just enough to fit the tallest slide.
  const [copyHeights, setCopyHeights] = useState<readonly number[]>([]);
  const measureCopy = (i: number, height: number) =>
    setCopyHeights((heights) => {
      if (heights[i] === height) return heights;
      const next = [...heights];
      next[i] = height;
      return next;
    });
  const continueBottom = Math.max(insets.bottom, space[4]) + space[6];
  const continueTop = frame.height - continueBottom - sizes.button.lg;
  const designTop = introPanelTop(frame);
  const room = continueTop - space[4] - (designTop + COPY_INSET);
  const lift = Math.min(
    Math.max(0, Math.max(0, ...copyHeights) - room),
    // Never past the status bar: past that the copy scrolls off the art.
    designTop - insets.top - space[10],
  );
  const panelTop = designTop - lift;

  const panelLift = useStagePanelLift();
  useEffect(() => {
    panelLift?.set(lift);
  }, [panelLift, lift]);
  useEffect(
    () => () => panelLift?.set(withSpring(0, springs.settle)),
    [panelLift],
  );

  const { k } = fit(frame);
  // The art board's top, where the Figma frame's top would be.
  const artTop = panelTop - 499 * k;

  return (
    <View style={styles.page}>
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill}>
          {slides.map((slide, i) => (
            <SlideView
              key={slide.title}
              slide={slide}
              index={i}
              position={position}
              frame={frame}
              artTop={artTop}
              panelTop={panelTop}
              artScale={k}
              reduced={reduced}
              current={i === index}
              onCopyLayout={measureCopy}
              motion={{
                play: i <= reached,
                active: i === index,
                // The first slide's art plays with the page's entrance; the
                // others as they slide in.
                delay: i === 0 ? baseDelay + 60 : 60,
              }}
            />
          ))}
        </View>
      </GestureDetector>

      <Rise
        index={0}
        // Figma centres the bars 35 pt into the panel; the row is 40 tall.
        style={[styles.pager, { top: panelTop + 15 }]}
      >
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Intro"
          accessibilityValue={{ text: `${index + 1} of ${slides.length}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === "increment" && index < LAST)
              show(index + 1);
            if (nativeEvent.actionName === "decrement" && index > 0)
              show(index - 1);
          }}
          style={styles.bars}
        >
          {slides.map((slide, i) => (
            <PagerBar
              key={slide.title}
              index={i}
              position={position}
              active={colors.onboarding.pagerActive}
              idle={colors.onboarding.pagerIdle}
            />
          ))}
        </View>
      </Rise>

      {onFinish && (
        <Rise index={0} style={[styles.skip, { top: insets.top + 17 }]}>
          <Button
            label="Skip"
            variant="secondary"
            size="sm"
            onPress={onFinish}
          />
        </Rise>
      )}

      <Rise index={3} style={[styles.continue, { bottom: continueBottom }]}>
        <Button
          label="Continue"
          onPress={next}
          disabled={index === LAST && !onFinish}
        />
      </Rise>
    </View>
  );
}

function SlideView({
  slide,
  index,
  position,
  frame,
  artTop,
  panelTop,
  artScale,
  reduced,
  current,
  onCopyLayout,
  motion,
}: {
  slide: Slide;
  index: number;
  position: SharedValue<number>;
  frame: Frame;
  artTop: number;
  panelTop: number;
  artScale: number;
  reduced: boolean;
  current: boolean;
  onCopyLayout: (index: number, height: number) => void;
  motion: SlideMotion;
}) {
  const width = frame.width;
  const Art = slide.art;

  // The art moves with the page; the text moves slower and fades, so the
  // next slide's words come in under this one's (parallax).
  const art = useAnimatedStyle(() => {
    const offset = index - position.get();
    if (reduced) {
      return {
        opacity: interpolate(
          Math.abs(offset),
          [0, 0.5],
          [1, 0],
          Extrapolation.CLAMP,
        ),
      };
    }
    return { transform: [{ translateX: offset * width }] };
  });
  const copy = useAnimatedStyle(() => {
    const offset = index - position.get();
    const opacity = interpolate(
      Math.abs(offset),
      [0, 0.5],
      [1, 0],
      Extrapolation.CLAMP,
    );
    if (reduced) return { opacity };
    return {
      opacity,
      transform: [{ translateX: offset * width * TEXT_PARALLAX }],
    };
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
    >
      <Animated.View style={[styles.art, { top: artTop }, art]}>
        <SlideMotionProvider value={motion}>
          <ArtBoard scale={artScale}>
            <Art />
          </ArtBoard>
        </SlideMotionProvider>
      </Animated.View>
      <Animated.View
        style={[styles.copy, { top: panelTop + COPY_INSET }, copy]}
        onLayout={(event) =>
          onCopyLayout(index, event.nativeEvent.layout.height)
        }
      >
        <Rise index={1}>
          <PageHeading
            current={current}
            variant="displaySmallEmphasized"
            style={[styles.center, styles.title]}
          >
            {slide.title}
          </PageHeading>
        </Rise>
        <Rise index={2}>
          <Text
            variant="bodyLargeEmphasized"
            tone="secondary"
            style={[styles.center, styles.body]}
          >
            {slide.body}
          </Text>
        </Rise>
      </Animated.View>
    </View>
  );
}

/** Where the title starts below the panel's top edge (Figma). */
const COPY_INSET = 89;

const BAR = { width: 7, height: 20, idleWidth: 5, idleHeight: 13 } as const;

function PagerBar({
  index,
  position,
  active,
  idle,
}: {
  index: number;
  position: SharedValue<number>;
  active: string;
  idle: string;
}) {
  const style = useAnimatedStyle(() => {
    const d = Math.min(1, Math.abs(position.get() - index));
    return {
      backgroundColor: interpolateColor(d, [0, 1], [active, idle]),
      transform: [
        { scaleX: interpolate(d, [0, 1], [1, BAR.idleWidth / BAR.width]) },
        { scaleY: interpolate(d, [0, 1], [1, BAR.idleHeight / BAR.height]) },
      ],
    };
  });
  return <Animated.View style={[styles.bar, style]} />;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  art: { position: "absolute", left: 0, right: 0, height: ART.height },
  copy: {
    position: "absolute",
    left: layout.screenPadding + space[1],
    right: layout.screenPadding + space[1],
    alignItems: "center",
  },
  center: { textAlign: "center" },
  /** Figma's title box, so lines break where the design breaks them. */
  title: { maxWidth: 362 },
  body: { marginTop: space[3], maxWidth: 306 },
  pager: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 40,
    paddingHorizontal: space[2],
  },
  bar: { width: BAR.width, height: BAR.height, borderRadius: radius.sm / 2 },
  skip: { position: "absolute", right: layout.screenPadding },
  continue: {
    position: "absolute",
    left: layout.screenPadding,
    right: layout.screenPadding,
  },
});
