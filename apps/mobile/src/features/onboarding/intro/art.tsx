// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The four intro illustrations (Figma I3-1 to I3-4, nodes 57:640, 57:696,
 * 57:752, 57:808), rebuilt part by part so each part can arrive on its own
 * and keep moving (./motion). Each is drawn on the design's 402 × 540 board
 * in design coordinates; `ArtBoard` scales the board to the screen with one
 * transform.
 *
 * Cards, chips, rings and glows are views coloured from tokens, so they
 * follow dark mode. The coins, trend line and arrow are Figma's vectors
 * (../stage/vectors). The art is decorative: hidden from screen readers, and
 * its text keeps its size when the user's text size changes.
 */
import { Bank } from "@untitledui/icons/Bank";
import { BarChart10 } from "@untitledui/icons/BarChart10";
import { Bus } from "@untitledui/icons/Bus";
import { Calendar } from "@untitledui/icons/Calendar";
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { Home02 } from "@untitledui/icons/Home02";
import { ShoppingCart01 } from "@untitledui/icons/ShoppingCart01";
import { Wallet02 } from "@untitledui/icons/Wallet02";
import { Wifi } from "@untitledui/icons/Wifi";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type TextStyle } from "react-native";

import { fonts, Icon, Text, useTheme, type UntitledIcon } from "@/ui";

import {
  STACK_COIN,
  StackCoin,
  StackShadow,
  TrendArrow,
  TrendLine,
  type StackCoinColors,
} from "../stage/vectors";
import { Box, Enter, FadeIn, Piece, Wipe, type Idle } from "./motion";

export const ART = { width: 402, height: 540 } as const;

/** The art board, scaled by `scale` about its top centre. */
export function ArtBoard({
  scale,
  children,
}: {
  scale: number;
  children: ReactNode;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.board,
        {
          marginLeft: -ART.width / 2,
          transform: [
            { translateY: (-ART.height * (1 - scale)) / 2 },
            { scale },
          ],
        },
      ]}
    >
      {children}
    </View>
  );
}

// ── Building blocks ───────────────────────────────────────────────────────────

/** Text in the art: fixed size, Manrope. */
function ArtText({
  size,
  weight,
  color,
  style,
  children,
}: {
  size: number;
  weight: keyof typeof fonts;
  color: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      style={[
        {
          fontFamily: fonts[weight],
          fontSize: size,
          lineHeight: Math.round(size * 1.36),
          color,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** An icon at an exact design size (the `<Icon>` sizes are a scale). */
function ArtIcon({
  icon,
  size,
  color,
}: {
  icon: UntitledIcon;
  size: number;
  color: string;
}) {
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.iconScale,
          {
            transform: [{ scale: size / 24 }],
            left: (size - 24) / 2,
            top: (size - 24) / 2,
          },
        ]}
      >
        <Icon icon={icon} size="lg" color={color} />
      </View>
    </View>
  );
}

/** A dot that pops in and twinkles. */
function Dot({
  x,
  y,
  size,
  color,
  at,
  period,
}: {
  x: number;
  y: number;
  size: number;
  color: string;
  at: number;
  period: number;
}) {
  return (
    <Piece
      x={x + size / 2}
      y={y + size / 2}
      at={at}
      from={{ scale: 0.2 }}
      idle={{ kind: "twinkle", period, offset: at }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </Piece>
  );
}

/** A blurred ellipse (Figma's layer blur), drawn as a radial gradient. */
function Haze({
  x,
  y,
  width,
  height,
  color,
  at,
  idle,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  at: number;
  idle?: Idle;
}) {
  return (
    <FadeIn
      at={at}
      duration={700}
      idle={idle}
      style={{ left: x, top: y, width, height }}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            experimental_backgroundImage: `radial-gradient(ellipse closest-side, ${color} 20%, ${transparent(color)} 100%)`,
          },
        ]}
      />
    </FadeIn>
  );
}

function useArt() {
  const { colors } = useTheme();
  return { a: colors.onboarding.art, p: colors };
}

// Brand colours that read the same in both schemes (the cards are brand art).
const brand = {
  lime: "#A8E063",
  surface: "#EEF9E4",
  surfaceHigh: "#CAE8B4",
  brand: "#2D6A2D",
  brandBright: "#4CAF50",
  darkGreen: "#0D1F0D",
  darkGreenMid: "#1A3A1A",
  white: "#FFFFFF",
} as const;

// ── I3-1: Every naira gets a job ─────────────────────────────────────────────
// The three budget cards drop in from above, one after another, landing with
// a bounce; each Assign pill pops once its card lands. Then they float.

type JobCard = {
  name: string;
  amount: string;
  icon: UntitledIcon;
  x: number;
  y: number;
  rotate: number;
  look: "lime" | "plain" | "brand";
};

const jobCards: JobCard[] = [
  {
    name: "Rent",
    amount: "₦250,000",
    icon: Home02,
    x: 197,
    y: 220,
    rotate: -7,
    look: "lime",
  },
  {
    name: "Groceries",
    amount: "₦45,000",
    icon: ShoppingCart01,
    x: 202,
    y: 290,
    rotate: 3,
    look: "plain",
  },
  {
    name: "Transport",
    amount: "₦30,000",
    icon: Bus,
    x: 206,
    y: 360,
    rotate: -4,
    look: "brand",
  },
];

export function JobsArt() {
  const { a } = useArt();
  return (
    <>
      {jobCards.map((card, i) => {
        const look = {
          lime: {
            fill: `linear-gradient(90deg, ${brand.lime}, ${brand.surfaceHigh})`,
            border: a.card,
            tile: brand.white,
            icon: brand.darkGreen,
            name: brand.darkGreen,
            amount: brand.darkGreenMid,
            pill: brand.darkGreen,
            pillText: brand.white,
          },
          plain: {
            fill: undefined,
            border: a.cardBorder,
            tile: a.tile,
            icon: a.title,
            name: a.title,
            amount: a.subtitle,
            pill: brand.lime,
            pillText: brand.darkGreen,
          },
          brand: {
            fill: `linear-gradient(90deg, ${brand.brand}, ${brand.darkGreenMid})`,
            border: a.card,
            tile: brand.surface,
            icon: brand.darkGreen,
            name: brand.white,
            amount: brand.surfaceHigh,
            pill: brand.lime,
            pillText: brand.darkGreen,
          },
        }[card.look];
        const at = i * 110;
        return (
          <Piece
            key={card.name}
            x={card.x}
            y={card.y}
            rotate={card.rotate}
            at={at}
            from={{ y: -140, rotate: i % 2 === 0 ? -10 : 10, scale: 0.9 }}
            idle={{
              kind: "bob",
              travel: 4,
              tilt: i % 2 === 0 ? 0.8 : -0.8,
              period: 2600 + i * 400,
              offset: 700 + at,
            }}
          >
            <View
              style={[
                styles.jobCard,
                {
                  borderColor: look.border,
                  backgroundColor: a.card,
                  experimental_backgroundImage: look.fill,
                  boxShadow: `0px 11.48px 22.96px ${a.shadow}`,
                },
              ]}
            >
              <View style={[styles.jobTile, { backgroundColor: look.tile }]}>
                <ArtIcon icon={card.icon} size={24.6} color={look.icon} />
              </View>
              <View style={styles.jobText}>
                <ArtText size={13.94} weight="bold" color={look.name}>
                  {card.name}
                </ArtText>
                <ArtText size={12.3} weight="semibold" color={look.amount}>
                  {card.amount}
                </ArtText>
              </View>
              <Pop at={at + 320}>
                <View style={[styles.assign, { backgroundColor: look.pill }]}>
                  <ArtText size={11.48} weight="bold" color={look.pillText}>
                    Assign
                  </ArtText>
                </View>
              </Pop>
            </View>
          </Piece>
        );
      })}
    </>
  );
}

/** Something small that pops into place inside a part. */
function Pop({ at, children }: { at: number; children: ReactNode }) {
  return (
    <Enter at={at} from={{ scale: 0.3 }}>
      {children}
    </Enter>
  );
}

// ── I3-2: All your money in one place ────────────────────────────────────────
// The glow rises; the bank card swings in from the left and the cash card
// from the right; their ticks pop and the balances rise. Then both float.

function TopHaze({ at }: { at: number }) {
  const { a } = useArt();
  return (
    <Haze
      x={-59}
      y={-230}
      width={520}
      height={470}
      color={a.haze}
      at={at}
      idle={{ kind: "breathe", scale: 1.06, period: 3200 }}
    />
  );
}

function FloatCard({
  label,
  x,
  y,
  rotate,
  at,
  from,
  idle,
  children,
}: {
  label: string;
  x: number;
  y: number;
  rotate: number;
  at: number;
  from: { x: number; rotate: number };
  idle: Idle;
  children: ReactNode;
}) {
  const { a, p } = useArt();
  return (
    <Piece x={x} y={y} rotate={rotate} at={at} from={from} idle={idle}>
      <View
        style={[
          styles.float,
          {
            backgroundColor: a.tile,
            borderColor: a.card,
            boxShadow: `0px 14.76px 27.88px ${a.shadow}`,
          },
        ]}
      >
        <View style={styles.floatHeader}>
          <ArtText size={13.12} weight="bold" color={a.title}>
            {label}
          </ArtText>
          <Pop at={at + 380}>
            <ArtIcon icon={CheckCircle} size={13.12} color={p.text.positive} />
          </Pop>
        </View>
        {children}
      </View>
    </Piece>
  );
}

export function AccountsArt() {
  return (
    <>
      <TopHaze at={0} />
      <FloatCard
        label="Bank"
        x={122}
        y={252}
        rotate={-8}
        at={60}
        from={{ x: -260, rotate: -24 }}
        idle={{ kind: "bob", travel: 6, tilt: 1.2, period: 2800, offset: 760 }}
      >
        <View
          style={[
            styles.floatArt,
            {
              experimental_backgroundImage: `linear-gradient(135deg, ${brand.brand} 14.286%, ${brand.darkGreen} 85.714%)`,
            },
          ]}
        >
          <View
            style={[
              styles.abs,
              {
                left: 16.4,
                top: -73.8,
                width: 180.4,
                height: 180.4,
                experimental_backgroundImage: `radial-gradient(circle closest-side, ${brand.brandBright} 10%, rgba(76, 175, 80, 0.5) 55%, rgba(76, 175, 80, 0) 100%)`,
              },
            ]}
          />
          <View
            style={[
              styles.abs,
              styles.cardChip,
              {
                experimental_backgroundImage: `linear-gradient(144deg, ${brand.lime} 14.286%, ${brand.surfaceHigh} 85.714%)`,
              },
            ]}
          />
          <View style={[styles.abs, { left: 91.84, top: 16.4 }]}>
            <ArtIcon icon={Bank} size={21.32} color={brand.white} />
          </View>
          <Box style={{ left: 14.76, top: 75.44 }} at={420} from={{ y: 10 }}>
            <ArtText size={9.84} weight="medium" color={brand.surfaceHigh}>
              Working balance
            </ArtText>
            <ArtText size={21.32} weight="bold" color={brand.white}>
              ₦420,000
            </ArtText>
          </Box>
        </View>
      </FloatCard>
      <FloatCard
        label="Cash"
        x={280}
        y={352}
        rotate={8}
        at={180}
        from={{ x: 260, rotate: 24 }}
        idle={{ kind: "bob", travel: 6, tilt: -1.2, period: 3200, offset: 880 }}
      >
        <View
          style={[
            styles.floatArt,
            {
              experimental_backgroundImage: `linear-gradient(135deg, ${brand.surfaceHigh} 14.286%, ${brand.lime} 85.714%)`,
            },
          ]}
        >
          <Box
            style={{ left: 31.16, top: 16.4, width: 65.6, height: 65.6 }}
            at={480}
            from={{ scale: 0.4 }}
          >
            <View style={styles.cashCoin} />
            <View style={[styles.abs, { left: 15.58, top: 15.58 }]}>
              <ArtIcon icon={Wallet02} size={34.44} color={brand.darkGreen} />
            </View>
          </Box>
          <Box style={{ left: 31.16, top: 93.48 }} at={560} from={{ y: 10 }}>
            <ArtText size={18.04} weight="bold" color={brand.darkGreen}>
              ₦12,000
            </ArtText>
          </Box>
        </View>
      </FloatCard>
    </>
  );
}

// ── I3-3: Targets keep your bills on track ───────────────────────────────────
// The rings ripple out from the centre and keep breathing like a pulse; the
// bullseye pops, then the three chips fly in from the side they sit on and
// float. Dots pop and twinkle.

function Chip({
  icon,
  tile,
  iconColor,
  lines,
  border,
}: {
  icon: UntitledIcon;
  tile: string;
  iconColor: string;
  /** The two lines of text, top first. */
  lines: [ReactNode, ReactNode];
  border?: boolean;
}) {
  const { a } = useArt();
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: a.card, boxShadow: `0px 12px 24px ${a.shadow}` },
        border && { borderWidth: 1, borderColor: a.cardBorder },
      ]}
    >
      <View style={[styles.chipTile, { backgroundColor: tile }]}>
        <ArtIcon icon={icon} size={19} color={iconColor} />
      </View>
      <View>{lines}</View>
    </View>
  );
}

/** The rings share a centre: (201, 286) on the board. */
const RING_CENTRE = { x: 201, y: 286 };

function Ring({
  size,
  colors,
  at,
  offset,
}: {
  size: number;
  colors: readonly string[];
  at: number;
  offset: number;
}) {
  return (
    <Piece
      x={RING_CENTRE.x}
      y={RING_CENTRE.y}
      at={at}
      from={{ scale: 0.55 }}
      spring={{ duration: 700, dampingRatio: 0.7 }}
      idle={{ kind: "breathe", scale: 1.035, period: 1800, offset }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          experimental_backgroundImage: `radial-gradient(circle closest-side, ${colors[0]}, ${colors[1]})`,
        }}
      />
    </Piece>
  );
}

export function TargetsArt() {
  const { a } = useArt();
  const caption = (text: string) => (
    <ArtText key="c" size={12} weight="regular" color={a.subtitle}>
      {text}
    </ArtText>
  );
  const title = (text: string) => (
    <ArtText key="t" size={14} weight="semibold" color={a.title}>
      {text}
    </ArtText>
  );
  return (
    <>
      <Ring size={250} colors={a.ringOuter} at={160} offset={1100} />
      <Ring size={194} colors={a.ringInner} at={80} offset={950} />
      <Ring size={138} colors={a.ringInner} at={0} offset={800} />
      <Piece x={RING_CENTRE.x} y={RING_CENTRE.y} at={120} from={{ scale: 0.3 }}>
        <View
          style={[
            styles.bullseye,
            {
              borderColor: a.card,
              experimental_backgroundImage:
                "linear-gradient(180deg, #76C659, #A5DE62)",
            },
          ]}
        >
          <Pop at={300}>
            <ArtIcon icon={Home02} size={36} color={brand.white} />
          </Pop>
        </View>
      </Piece>
      <Piece
        x={105.4}
        y={175.1}
        rotate={-5}
        at={260}
        from={{ x: -200, rotate: -20 }}
        idle={{ kind: "bob", travel: 5, tilt: 1, period: 2400, offset: 900 }}
      >
        <Chip
          icon={CheckCircle}
          tile={brand.lime}
          iconColor={brand.darkGreen}
          lines={[title("Rent funded"), caption("₦250,000")]}
        />
      </Piece>
      <Piece
        x={304.9}
        y={245.1}
        rotate={5}
        at={360}
        from={{ x: 200, rotate: 20 }}
        idle={{ kind: "bob", travel: 5, tilt: -1, period: 2800, offset: 1000 }}
      >
        <Chip
          icon={Calendar}
          tile={a.tile}
          iconColor={a.title}
          lines={[title("Due 28 Dec"), caption("On track")]}
        />
      </Piece>
      <Piece
        x={106.9}
        y={390.9}
        rotate={4}
        at={460}
        from={{ x: -200, rotate: -16 }}
        idle={{ kind: "bob", travel: 5, tilt: 1, period: 2600, offset: 1100 }}
      >
        <Chip
          icon={Wifi}
          tile={a.warningTile}
          iconColor={a.warningIcon}
          lines={[title("Internet"), caption("₦6,500 more")]}
        />
      </Piece>
      <Dot
        x={330}
        y={150}
        size={10}
        color={brand.brandBright}
        at={520}
        period={1400}
      />
      <Dot x={44} y={284} size={8} color={brand.lime} at={580} period={1700} />
      <Dot
        x={318}
        y={388}
        size={12}
        color={brand.lime}
        at={640}
        period={1500}
      />
      <Dot
        x={246}
        y={424}
        size={6}
        color={brand.brand}
        at={700}
        period={1900}
      />
    </>
  );
}

// ── I3-4: Watch your money grow ──────────────────────────────────────────────
// The stacks build up coin by coin, left to right, each coin dropping onto
// the one below. The trend line draws itself over them and the arrow head
// snaps on at the end; the net-worth chip swings in. Then the chip and arrow
// float and the dots twinkle.

type Stack = { count: number; x: number; colors: StackCoinColors };

/** Left to right; every stack stands on y = 436 (its bottom coin's box at 403). */
const stacks: Stack[] = [
  {
    count: 3,
    x: 62,
    colors: {
      edge: [brand.surfaceHigh, brand.brandBright],
      face: [brand.surface, brand.surfaceHigh],
    },
  },
  {
    count: 5,
    x: 134,
    colors: {
      edge: [brand.lime, brand.brandBright],
      face: [brand.surfaceHigh, brand.lime],
    },
  },
  {
    count: 8,
    x: 206,
    colors: {
      edge: [brand.brandBright, brand.brand],
      face: [brand.lime, brand.brandBright],
    },
  },
  {
    count: 11,
    x: 278,
    colors: {
      edge: [brand.brand, brand.darkGreenMid],
      face: [brand.brandBright, brand.brand],
    },
  },
];
const STACK_FLOOR = 403;
/** Each stack starts this long after the one before; coins land this far apart. */
const STACK_GAP = 120;
const COIN_GAP = 45;
/** A coin landing: quick, with a small bounce. */
const LAND = { duration: 420, dampingRatio: 0.55 } as const;

function CoinStack({ stack, index }: { stack: Stack; index: number }) {
  const start = index * STACK_GAP;
  const topCoin = stack.count - 1;
  return (
    <>
      {/* The shadow is the whole stack's silhouette, so it comes in once the
          top coin has landed, not while the stack is still building. */}
      <FadeIn
        at={start + topCoin * COIN_GAP + 200}
        duration={400}
        style={{
          left: stack.x - 18,
          top: STACK_FLOOR - topCoin * STACK_COIN.pitch - 8,
        }}
      >
        <StackShadow count={stack.count} />
      </FadeIn>
      {Array.from({ length: stack.count }, (_, k) => (
        <Box
          key={k}
          style={{
            left: stack.x,
            top: STACK_FLOOR - k * STACK_COIN.pitch,
            width: STACK_COIN.width,
            height: STACK_COIN.height,
          }}
          at={start + k * COIN_GAP}
          from={{ y: -70 }}
          spring={LAND}
        >
          <StackCoin
            colors={stack.colors}
            naira={index === stacks.length - 1 && k === topCoin}
          />
        </Box>
      ))}
    </>
  );
}

export function GrowthArt() {
  const { a } = useArt();
  const built = (stacks.length - 1) * STACK_GAP + 10 * COIN_GAP;
  return (
    <>
      <TopHaze at={0} />
      <Haze x={33} y={370} width={336} height={116} color={a.haze} at={0} />
      {stacks.map((stack, i) => (
        <CoinStack key={stack.x} stack={stack} index={i} />
      ))}
      <Wipe
        x={47}
        y={183}
        width={286}
        height={178}
        at={built - 250}
        duration={650}
      >
        <TrendLine />
      </Wipe>
      <Box
        style={{ left: 292.5, top: 169.5, width: 64, height: 55 }}
        at={built + 300}
        from={{ x: -24, y: 18, scale: 0.4, rotate: -30 }}
        idle={{
          kind: "bob",
          travel: 3,
          tilt: 0,
          period: 1400,
          offset: built + 900,
        }}
      >
        <TrendArrow />
      </Box>
      <Piece
        x={134.3}
        y={243.6}
        rotate={-22.19}
        at={220}
        from={{ y: -60, rotate: -40, scale: 0.6 }}
        idle={{ kind: "bob", travel: 5, tilt: 1.2, period: 2600, offset: 1000 }}
      >
        <Chip
          icon={BarChart10}
          tile={brand.lime}
          iconColor={brand.darkGreen}
          border
          lines={[
            <ArtText key="t" size={12} weight="regular" color={a.subtitle}>
              Net worth
            </ArtText>,
            <ArtText key="c" size={16} weight="semibold" color={a.title}>
              ₦1,250,000
            </ArtText>,
          ]}
        />
      </Piece>
      <Dot
        x={352}
        y={250}
        size={10}
        color={brand.lime}
        at={built}
        period={1500}
      />
      <Dot
        x={44}
        y={308}
        size={7}
        color={brand.brand}
        at={built + 60}
        period={1800}
      />
      <Dot
        x={250}
        y={150}
        size={8}
        color={brand.brandBright}
        at={built + 120}
        period={1600}
      />
      <Dot
        x={358}
        y={382}
        size={6}
        color={brand.brandBright}
        at={built + 180}
        period={1900}
      />
    </>
  );
}

/** `rgba(r, g, b, x)` → `rgba(r, g, b, 0)`, for gradients that fade out. */
function transparent(rgba: string): string {
  return rgba.replace(/,\s*[\d.]+\)$/, ", 0)");
}

const styles = StyleSheet.create({
  board: {
    position: "absolute",
    left: "50%",
    top: 0,
    width: ART.width,
    height: ART.height,
  },
  abs: { position: "absolute" },
  iconScale: { position: "absolute", width: 24, height: 24 },
  jobCard: {
    width: 270.6,
    height: 75.44,
    borderRadius: 21.32,
    borderWidth: 2.05,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 6.56,
    paddingRight: 10,
    overflow: "hidden",
  },
  jobTile: {
    width: 54.12,
    height: 54.12,
    borderRadius: 14.76,
    alignItems: "center",
    justifyContent: "center",
  },
  jobText: { flex: 1, marginLeft: 11.48, gap: 2 },
  assign: {
    borderRadius: 999,
    paddingHorizontal: 11.48,
    paddingVertical: 7.38,
    boxShadow: "0px 4.1px 8.2px rgba(13, 38, 13, 0.14)",
  },
  float: {
    width: 137.76,
    height: 170.56,
    borderRadius: 27.88,
    borderWidth: 2.46,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  floatHeader: {
    position: "absolute",
    left: 42.64,
    top: 6.56,
    flexDirection: "row",
    alignItems: "center",
    gap: 4.1,
  },
  floatArt: {
    position: "absolute",
    left: 2.46,
    top: 35.26,
    width: 127.92,
    height: 127.92,
    borderRadius: 22.96,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  cardChip: {
    left: 14.76,
    top: 18.04,
    width: 26.24,
    height: 18.86,
    borderRadius: 4.92,
  },
  cashCoin: {
    width: 65.6,
    height: 65.6,
    borderRadius: 32.8,
    backgroundColor: "#FFFFFF",
    boxShadow: "0px 8.2px 14.76px rgba(13, 38, 13, 0.16)",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 8,
    borderRadius: 18,
    borderCurve: "continuous",
  },
  chipTile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bullseye: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
});
