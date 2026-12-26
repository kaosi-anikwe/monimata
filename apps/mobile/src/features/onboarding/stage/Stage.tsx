// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The persistent scene behind every onboarding page: backdrop, glow, logo,
 * coins and sheet. Each page names a pose; moving to a new pose springs every
 * element from where it is to where the pose puts it. Everything animated
 * here is `transform` or `opacity`, on the UI thread.
 */
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { useTheme } from "@/ui";

import {
  coins,
  LOGO_BASE,
  LogoMark,
  logoShadowImage,
  SHADOW,
  type CoinSpec,
} from "./art";
import {
  fit,
  springs,
  stagePose,
  stageTiming,
  type Frame,
  type PoseName,
} from "./poses";

/**
 * The auth pages' green header, drawn across the whole screen. AuthPage
 * paints the same gradient over its header band, so the two line up.
 */
export function authHeaderImage(stops: readonly string[]): string {
  return `linear-gradient(156deg, ${stops[0]} 0%, ${stops[1]} 83%)`;
}

type Spring = { duration: number; dampingRatio: number };

/**
 * Pages that scroll (the auth sheet) write their offset here, so the logo
 * and sheet move with the content.
 */
const StageScrollContext = createContext<SharedValue<number> | null>(null);

export function useStageScroll(): SharedValue<number> | null {
  return use(StageScrollContext);
}

/**
 * How far the intro lifts its panel above the pose's place, when large text
 * needs more room under the panel's edge than the design leaves.
 */
const StagePanelLiftContext = createContext<SharedValue<number> | null>(null);

export function useStagePanelLift(): SharedValue<number> | null {
  return use(StagePanelLiftContext);
}

type Motion = {
  delay: number;
  spring?: Spring;
  /** Plain timing instead of a spring (backdrop fades). */
  timingMs?: number;
  reduced: boolean;
};

/** A shared value that follows `target`: set at mount, animated after. */
function useFollow(target: number, motion: Motion): SharedValue<number> {
  const value = useSharedValue(target);
  const { delay, spring, timingMs, reduced } = motion;
  const duration = spring?.duration;
  const dampingRatio = spring?.dampingRatio;
  useEffect(() => {
    const animation = reduced
      ? withTiming(target, { duration: 200 })
      : timingMs !== undefined || duration === undefined
        ? withTiming(target, { duration: timingMs ?? 400 })
        : withSpring(target, { duration, dampingRatio });
    value.set(delay > 0 && !reduced ? withDelay(delay, animation) : animation);
  }, [target, delay, duration, dampingRatio, timingMs, reduced, value]);
  return value;
}

export type StageProps = {
  pose: PoseName;
  frame: Frame;
  /** Called after the first frame is laid out (hide the native splash then). */
  onFirstLayout?: () => void;
  /** The page, drawn over the stage; it can move the stage's sheets. */
  children?: ReactNode;
};

export function Stage({ pose, frame, onFirstLayout, children }: StageProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const scroll = useSharedValue(0);
  const panelLift = useSharedValue(0);

  // The pose we're coming from decides the choreography.
  const [move, setMove] = useState({ from: pose, to: pose });
  if (move.to !== pose) setMove({ from: move.to, to: pose });
  const from = move.to !== pose ? move.to : move.from;

  const target = stagePose(pose, frame);
  const timing = stageTiming(from, pose);
  const { k, ky } = fit(frame);
  const o = colors.onboarding;

  const fade = (delay = 0): Motion => ({
    delay,
    timingMs: timing.backdropMs,
    reduced,
  });

  const auth = useFollow(target.backdrop.auth, fade());
  const plain = useFollow(target.backdrop.plain, fade());
  const building = useFollow(target.backdrop.building, fade());
  const splash = useFollow(target.backdrop.splash, fade());
  const glow = useFollow(target.glow, fade(timing.logoDelay));

  const backdrop = {
    auth: useAnimatedStyle(() => ({ opacity: auth.get() })),
    plain: useAnimatedStyle(() => ({ opacity: plain.get() })),
    building: useAnimatedStyle(() => ({ opacity: building.get() })),
    splash: useAnimatedStyle(() => ({ opacity: splash.get() })),
    glow: useAnimatedStyle(() => ({ opacity: glow.get() })),
  };

  const glowSize = 620 * k;
  const coreSize = 390 * k;

  return (
    <StageScrollContext value={scroll}>
      <StagePanelLiftContext value={panelLift}>
        <View
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          onLayout={onFirstLayout}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                experimental_backgroundImage: `linear-gradient(180deg, ${o.welcome[0]} 0%, ${o.welcome[1]} 100%)`,
              },
            ]}
          />
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                experimental_backgroundImage: authHeaderImage(o.authHeader),
              },
              backdrop.auth,
            ]}
          />
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.background.screen },
              backdrop.plain,
            ]}
          />
          {/* Building your plan: lime fading down the top of the page. */}
          <Animated.View
            style={[
              styles.absolute,
              {
                left: 0,
                right: 0,
                top: 0,
                height: BUILDING_WASH * ky,
                experimental_backgroundImage: `linear-gradient(180deg, ${o.buildingWash[0]} 0%, ${o.buildingWash[1]} 100%)`,
              },
              backdrop.building,
            ]}
          />
          {/* The native splash's green: the cold start begins as a copy of it,
            with the logo below in the same place. */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: o.splash },
              backdrop.splash,
            ]}
          />

          <Animated.View style={backdrop.glow}>
            <View
              style={[
                styles.absolute,
                {
                  width: glowSize,
                  height: glowSize,
                  left: frame.width / 2 - glowSize / 2,
                  top: 300 * ky - glowSize / 2,
                  experimental_backgroundImage: `radial-gradient(circle closest-side, ${o.glow[0]} 0%, ${o.glow[0]} 25%, ${o.glow[1]} 100%)`,
                },
              ]}
            />
            <View
              style={[
                styles.absolute,
                {
                  width: coreSize,
                  height: coreSize,
                  left: frame.width / 2 + 14 * k - coreSize / 2,
                  top: 285 * ky - coreSize / 2,
                  experimental_backgroundImage: `radial-gradient(circle closest-side, ${o.glowCore[0]} 0%, ${o.glowCore[0]} 20%, ${o.glowCore[1]} 100%)`,
                },
              ]}
            />
          </Animated.View>

          {/* The auth card sits under the logo, which rests in its top edge. */}
          <Sheet
            top={target.sheet}
            height={frame.height}
            delay={timing.sheetDelay}
            reduced={reduced}
            scroll={scroll}
            color={colors.background.sheet}
            radius={SHEET_RADIUS}
          />

          {coins.map((coin, i) =>
            coin.front ? null : (
              <Coin
                key={coin.name}
                spec={coin}
                pose={target.coins[i]}
                delay={timing.coinDelay(i)}
                hover={target.hover}
                reduced={reduced}
              />
            ),
          )}

          <Logo
            pose={target.logo}
            delay={timing.logoDelay}
            reduced={reduced}
            scroll={scroll}
          />

          {coins.map((coin, i) =>
            coin.front ? (
              <Coin
                key={coin.name}
                spec={coin}
                pose={target.coins[i]}
                delay={timing.coinDelay(i)}
                hover={target.hover}
                reduced={reduced}
              />
            ) : null,
          )}

          <Sheet
            top={target.panel}
            height={frame.height}
            delay={timing.sheetDelay}
            reduced={reduced}
            scroll={panelLift}
            color={colors.background.sheet}
            radius={PANEL_RADIUS}
            edge={o.panelEdge}
          />
        </View>
        {children}
      </StagePanelLiftContext>
    </StageScrollContext>
  );
}

const SHADOW_SCALE = LOGO_BASE / SHADOW.forLogo;
/** Height of the Building page's lime wash (Figma: 482). */
const BUILDING_WASH = 482;
/** The logo's breath on Building: up 4% and back, 1.6 s a cycle. */
const BREATH = { scale: 1.04, halfPeriodMs: 800 };

function Logo({
  pose,
  delay,
  reduced,
  scroll,
}: {
  pose: ReturnType<typeof stagePose>["logo"];
  delay: number;
  reduced: boolean;
  scroll: SharedValue<number>;
}) {
  const motion: Motion = { delay, spring: springs.bounce, reduced };
  const x = useFollow(pose.x, motion);
  const y = useFollow(pose.y, motion);
  const scale = useFollow(pose.scale, motion);
  const rotate = useFollow(pose.rotate, motion);
  const opacity = useFollow(pose.opacity, {
    delay,
    timingMs: 300,
    reduced,
  });
  const shadow = useFollow(pose.shadow, { delay, timingMs: 400, reduced });

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() - LOGO_BASE / 2 },
      { translateY: y.get() - LOGO_BASE / 2 - scroll.get() },
      { rotate: `${rotate.get()}deg` },
      { scale: scale.get() },
    ],
  }));
  const shadowStyle = useAnimatedStyle(() => ({ opacity: shadow.get() }));
  // Like the coins' hover: an inner view, so the loop never fights the pose.
  const breathing = pose.breathe && !reduced;

  return (
    <Animated.View style={[styles.logo, style]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          breathing
            ? {
                animationName: {
                  from: { transform: [{ scale: 1 }] },
                  to: { transform: [{ scale: BREATH.scale }] },
                },
                animationDuration: BREATH.halfPeriodMs,
                animationIterationCount: "infinite",
                animationDirection: "alternate",
                animationTimingFunction: "ease-in-out",
              }
            : null,
        ]}
      >
        <Animated.Image
          source={logoShadowImage}
          style={[
            styles.absolute,
            {
              left: -SHADOW.inset * SHADOW_SCALE,
              top: -SHADOW.inset * SHADOW_SCALE,
              width: SHADOW.size * SHADOW_SCALE,
              height: SHADOW.size * SHADOW_SCALE,
            },
            shadowStyle,
          ]}
        />
        <LogoMark />
      </Animated.View>
    </Animated.View>
  );
}

function Coin({
  spec,
  pose,
  delay,
  hover,
  reduced,
}: {
  spec: CoinSpec;
  pose: ReturnType<typeof stagePose>["coins"][number];
  delay: number;
  hover: boolean;
  reduced: boolean;
}) {
  const motion: Motion = { delay, spring: springs.bounce, reduced };
  const x = useFollow(pose.x, motion);
  const y = useFollow(pose.y, motion);
  const scale = useFollow(pose.scale, motion);
  const rotate = useFollow(pose.rotate, motion);
  const opacity = useFollow(pose.opacity, { delay, timingMs: 250, reduced });

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() - spec.width / 2 },
      { translateY: y.get() - spec.height / 2 },
      { rotate: `${rotate.get()}deg` },
      { scale: scale.get() },
    ],
  }));

  // The loop runs only while the coin is on screen, and never under reduced
  // motion. It lives on an inner view so it never fights the pose spring.
  const floating = hover && !reduced;

  return (
    <Animated.View
      style={[
        styles.absolute,
        { left: 0, top: 0, width: spec.width, height: spec.height },
        style,
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          floating
            ? {
                animationName: {
                  from: { transform: [{ translateY: 0 }, { rotate: "0deg" }] },
                  to: {
                    transform: [
                      { translateY: -spec.hover.travel },
                      { rotate: `${spec.hover.tilt}deg` },
                    ],
                  },
                },
                animationDuration: spec.hover.period,
                animationDelay: spec.hover.offset,
                animationIterationCount: "infinite",
                animationDirection: "alternate",
                animationTimingFunction: "ease-in-out",
              }
            : null,
        ]}
      >
        <View
          style={[
            styles.absolute,
            { left: spec.imageLeft, top: spec.imageTop },
          ]}
        >
          <spec.Vector width={spec.imageWidth} height={spec.imageHeight} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const SHEET_RADIUS = 28;
const PANEL_RADIUS = 48;
/** The intro panel's lime edge: 3 pt wide, fading out down the sides. */
const EDGE = { width: 3, fade: 55 };

/**
 * A white sheet sliding up from the bottom. Taller than the screen, so a
 * spring's overshoot never shows a gap under it.
 */
function Sheet({
  top,
  height,
  delay,
  reduced,
  scroll,
  color,
  radius,
  edge,
}: {
  top: number;
  height: number;
  delay: number;
  reduced: boolean;
  /** Moves the sheet up: the auth page's scroll, or the intro panel's lift. */
  scroll: SharedValue<number> | null;
  color: string;
  radius: number;
  /** Colour of the lime edge, which fades into the sheet. */
  edge?: string;
}) {
  const y = useFollow(top, { delay, spring: springs.settle, reduced });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() - (scroll ? scroll.get() : 0) }],
  }));
  const shape = {
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
  };
  return (
    <Animated.View
      style={[
        styles.sheet,
        shape,
        { height: height * 1.5 },
        edge
          ? {
              experimental_backgroundImage: `linear-gradient(180deg, ${edge} 0px, ${color} ${EDGE.fade}px)`,
              boxShadow: "0px -10px 28px rgba(13, 38, 13, 0.08)",
            }
          : { backgroundColor: color },
        style,
      ]}
    >
      {edge && (
        <View
          style={[
            styles.sheetFace,
            {
              backgroundColor: color,
              borderTopLeftRadius: radius - EDGE.width,
              borderTopRightRadius: radius - EDGE.width,
            },
          ]}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  absolute: { position: "absolute" },
  logo: {
    position: "absolute",
    left: 0,
    top: 0,
    width: LOGO_BASE,
    height: LOGO_BASE,
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    borderCurve: "continuous",
  },
  sheetFace: {
    position: "absolute",
    top: EDGE.width,
    left: EDGE.width,
    right: EDGE.width,
    bottom: 0,
    borderCurve: "continuous",
  },
});
