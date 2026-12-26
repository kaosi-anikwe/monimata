// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The stage's images and where each coin sits on the Welcome screen.
 *
 * Coins are Figma's vectors (Welcome, node 50:215, in ./vectors), drawn
 * unrotated so rotation stays a transform the stage can animate. Numbers are
 * design points on the 402 × 874 frame.
 */
import type { ComponentType } from "react";
import { StyleSheet, View, type ImageSourcePropType } from "react-native";

import {
  CoinFar1,
  CoinFar2,
  CoinForeground,
  CoinFrontLeft,
  CoinFrontRight,
  CoinRight,
  CoinTopLeft,
  Logo,
  LOGO_ASPECT,
  type VectorSize,
} from "./vectors";

/** The Welcome logo's drop shadow (0 18 28, #0d400d at 30%), as its own layer. */
export const logoShadowImage: ImageSourcePropType = require("../../../../assets/onboarding/logo-shadow.png");

/** The size the logo is laid out at; poses scale it from here. */
export const LOGO_BASE = 220;

/**
 * The logo's width on the native splash, which the stage's first frame
 * matches. Android 12+ draws the splash icon at 288 dp and shows only a
 * 192 dp circle of it, so assets/icons/splash-logo.png is a 288 dp canvas
 * with the whole mark inside that circle; app.json gives iOS the same
 * 288 pt image width.
 */
export const SPLASH_LOGO = 152;

/**
 * Drawn larger than it's shown, then scaled down: the stage scales the logo
 * up to 236 pt on Welcome, and a vector scaled past its drawn size blurs.
 */
const LOGO_DRAWN = 280;

/** The logo mark, centred in its LOGO_BASE square. */
export function LogoMark() {
  const scale = LOGO_BASE / LOGO_DRAWN;
  return (
    <View style={styles.logoBox}>
      <View style={{ transform: [{ scale }] }}>
        <Logo width={LOGO_DRAWN} height={LOGO_DRAWN / LOGO_ASPECT} />
      </View>
    </View>
  );
}
/** The shadow layer: 376 pt for a 236 pt logo, the logo inset 70 pt. */
export const SHADOW = { size: 376, inset: 70, forLogo: 236 } as const;

export type CoinSpec = {
  name: string;
  /** The coin, drawn from Figma's vector. */
  Vector: ComponentType<VectorSize>;
  /** Centre on the Welcome frame. */
  x: number;
  y: number;
  /** The coin's box (what Figma rotates). */
  width: number;
  height: number;
  rotate: number;
  /** The vector overhangs the box for its shadow: offset and size. */
  imageLeft: number;
  imageTop: number;
  imageWidth: number;
  imageHeight: number;
  /** In front of the logo? */
  front: boolean;
  /** Hover loop: travel (pt), tilt (deg), half-period (ms), start offset (ms). */
  hover: { travel: number; tilt: number; period: number; offset: number };
};

export const coins: readonly CoinSpec[] = [
  {
    name: "far1",
    Vector: CoinFar1,
    x: 318,
    y: 142,
    width: 34,
    height: 28.56,
    rotate: -24,
    imageLeft: 0,
    imageTop: 0,
    imageWidth: 34,
    imageHeight: 28.56,
    front: false,
    hover: { travel: 5, tilt: 3, period: 2100, offset: 0 },
  },
  {
    name: "far2",
    Vector: CoinFar2,
    x: 42,
    y: 336,
    width: 30,
    height: 22.6,
    rotate: 30,
    imageLeft: -4,
    imageTop: -4,
    imageWidth: 38,
    imageHeight: 30.6,
    front: false,
    hover: { travel: 4, tilt: 4, period: 1900, offset: 600 },
  },
  {
    name: "topLeft",
    Vector: CoinTopLeft,
    x: 55.87,
    y: 172.9,
    width: 53.42,
    height: 41.67,
    rotate: 24,
    imageLeft: -21.37,
    imageTop: -8.9,
    imageWidth: 96.15,
    imageHeight: 84.4,
    front: false,
    hover: { travel: 8, tilt: 3, period: 1600, offset: 300 },
  },
  {
    name: "right",
    Vector: CoinRight,
    x: 367.71,
    y: 231.34,
    width: 54.78,
    height: 35.06,
    rotate: -28,
    imageLeft: -19.33,
    imageTop: -8.06,
    imageWidth: 93.44,
    imageHeight: 73.72,
    front: false,
    hover: { travel: 9, tilt: 4, period: 1800, offset: 900 },
  },
  {
    name: "frontLeft",
    Vector: CoinFrontLeft,
    x: 61.19,
    y: 457.74,
    width: 77.43,
    height: 54.2,
    rotate: 18,
    imageLeft: -17.87,
    imageTop: -7.45,
    imageWidth: 113.16,
    imageHeight: 89.93,
    front: true,
    hover: { travel: 10, tilt: 3, period: 1450, offset: 150 },
  },
  {
    name: "frontRight",
    Vector: CoinFrontRight,
    x: 349.99,
    y: 424.66,
    width: 64.44,
    height: 37.38,
    rotate: -20,
    imageLeft: -19.33,
    imageTop: -8.05,
    imageWidth: 103.11,
    imageHeight: 76.04,
    front: true,
    hover: { travel: 9, tilt: 4, period: 1700, offset: 700 },
  },
  {
    name: "foreground",
    Vector: CoinForeground,
    x: 399.93,
    y: 353.78,
    width: 41.89,
    height: 34.35,
    rotate: -36,
    imageLeft: -4.83,
    imageTop: -4.83,
    imageWidth: 51.56,
    imageHeight: 44.02,
    front: true,
    hover: { travel: 6, tilt: 5, period: 2000, offset: 450 },
  },
];

const styles = StyleSheet.create({
  logoBox: {
    width: LOGO_BASE,
    height: LOGO_BASE,
    alignItems: "center",
    justifyContent: "center",
  },
});
