// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * "Your plan is ready" (Figma 74:19496, O17): the plan exists, the trial is
 * running, and the last thing to check is the plan's currency. "Start
 * planning" saves it if it changed and opens the app.
 *
 * The art is laid out on Figma's 402 × 490 board and scaled to the screen:
 * the hero coin drops in and bounces, the small coins and the confetti
 * burst out from behind it once, then everything hovers. The phone gives a
 * success tap as the hero lands.
 */
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { Check } from "@untitledui/icons/Check";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useCurrentUser } from "@/lib/auth/session";
import {
  currency,
  DEFAULT_CURRENCY,
  currencyLabel,
} from "@/lib/money/currencies";
import {
  Button,
  fonts,
  Icon,
  layout,
  radius,
  space,
  successFeedback,
  Text,
  useTheme,
} from "@/ui";

import { PageHeading } from "../components/PageHeading";
import { startPlanning } from "../api/plan";
import { FormMessage } from "../components/FormMessage";
import { BottomActions } from "../components/QuestionPage";
import { Piece, SlideMotionProvider, type Idle } from "../intro/motion";
import { Rise, usePageMotion } from "../stage/enter";
import { fit, springs, type Frame } from "../stage/poses";
import { CurrencySheet, FlagCircle } from "../sheets/CurrencySheet";
import { setPlanCurrency, useOnboarding } from "../store";
import {
  CoinFarLeft,
  CoinFarRight,
  CoinLeft,
  CoinRight,
  HeroCoin,
  ReadyGlow,
} from "../ready/vectors";

/** Figma's art board: the top 490 pt of the frame. */
const BOARD = { width: 402, height: 490 };
/** Where the coins burst from: the hero coin's centre. */
const HERO = { x: 201, y: 262 };
/** The glow and rings' centre. */
const HALO = { x: 201, y: 270 };
const RINGS = [
  { size: 240, opacity: 0.9 },
  { size: 328, opacity: 0.55 },
];
/** When the hero coin lands, after the page's own delay (ms). */
const LANDS_AT = 520;

/**
 * Each coin: its centre and turn, its box, and how far its exported art
 * (with the shadow) reaches past the box, as fractions of the box.
 */
type CoinSpec = {
  x: number;
  y: number;
  rotate: number;
  box: { w: number; h: number };
  inset: { t: number; r: number; b: number; l: number };
  art: (props: object) => ReactNode;
};

const SMALL_COINS: CoinSpec[] = [
  {
    x: 336,
    y: 176,
    rotate: -26,
    box: { w: 35.262, h: 27.035 },
    inset: { t: 0.1174, r: 0.2, b: 0.4043, l: 0.2 },
    art: CoinRight,
  },
  {
    x: 72,
    y: 362,
    rotate: 18,
    box: { w: 51.093, h: 36.191 },
    inset: { t: 0.1271, r: 0.2, b: 0.4376, l: 0.2 },
    art: CoinLeft,
  },
  {
    x: 66,
    y: 170,
    rotate: 24,
    box: { w: 27.558, h: 22.548 },
    inset: { t: 0.0833, r: 0.0682, b: 0.0833, l: 0.0682 },
    art: CoinFarLeft,
  },
  {
    x: 348,
    y: 388,
    rotate: -22,
    box: { w: 32.432, h: 27.928 },
    inset: { t: 0.129, r: 0.1111, b: 0.129, l: 0.1111 },
    art: CoinFarRight,
  },
];

const HERO_COIN: CoinSpec = {
  x: HERO.x,
  y: HERO.y,
  rotate: -12,
  box: { w: 159.631, h: 158.002 },
  inset: { t: 0.0909, r: 0.2, b: 0.3132, l: 0.2 },
  art: HeroCoin,
};

/** Confetti: centre, size, corner radius, colour (index), turn. */
const CONFETTI = [
  { x: 117.43, y: 114.6, w: 16, h: 6, r: 3, c: 0, rotate: 30 },
  { x: 264, y: 100, w: 8, h: 8, r: 4, c: 1, rotate: 0 },
  { x: 316.82, y: 258.51, w: 18, h: 6, r: 3, c: 2, rotate: -40 },
  { x: 88.5, y: 266.5, w: 9, h: 9, r: 4.5, c: 3, rotate: 0 },
  { x: 144.53, y: 403.48, w: 16, h: 6, r: 3, c: 1, rotate: -24 },
  { x: 305, y: 425, w: 10, h: 10, r: 5, c: 0, rotate: 0 },
  { x: 201.67, y: 79.19, w: 14, h: 5, r: 2.5, c: 2, rotate: -60 },
  { x: 39.96, y: 247.17, w: 14, h: 5, r: 2.5, c: 1, rotate: 55 },
  { x: 376, y: 308, w: 8, h: 8, r: 4, c: 3, rotate: 0 },
  { x: 234.49, y: 437.56, w: 16, h: 6, r: 3, c: 0, rotate: 20 },
];

/** The pill's centre on the board (Figma: top 416, 42 tall). */
const PILL_Y = 437;

const hover = (period: number, offset: number, tilt = 3): Idle => ({
  kind: "bob",
  travel: 4,
  tilt,
  period,
  offset,
});

/** From the hero's centre to `x, y`: where a burst piece starts. */
function fromHero(x: number, y: number, rotate = 0) {
  return {
    x: (HERO.x - x) * 0.85,
    y: (HERO.y - y) * 0.85,
    scale: 0.2,
    rotate: rotate - 90,
  };
}

export function ReadyPage({ frame }: { frame: Frame }) {
  const { colors } = useTheme();
  const page = usePageMotion();
  const { k } = fit(frame);
  const r = colors.onboarding.ready;
  const { data: me } = useCurrentUser();
  const answeredName = useOnboarding((state) => state.answers.firstName);
  const planId = useOnboarding((state) => state.newPlanId);
  const picked = useOnboarding((state) => state.planCurrency);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const name = me?.first_name || answeredName;
  const shown = currency(picked ?? DEFAULT_CURRENCY);

  // The success tap, as the hero coin lands.
  useEffect(() => {
    const timer = setTimeout(successFeedback, page.baseDelay + LANDS_AT);
    return () => clearTimeout(timer);
  }, [page.baseDelay]);

  async function start() {
    if (!planId) return;
    setSaving(true);
    setMessage(null);
    try {
      // The app opens once the plan is chosen.
      await startPlanning(planId, picked);
    } catch (error) {
      setMessage(errorMessage(error));
      setSaving(false);
    }
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.board,
          {
            marginLeft: -BOARD.width / 2,
            transform: [
              { translateY: (-BOARD.height * (1 - k)) / 2 },
              { scale: k },
            ],
          },
        ]}
      >
        <SlideMotionProvider
          value={{ play: true, active: true, delay: page.baseDelay }}
        >
          <Piece
            x={HALO.x}
            y={HALO.y}
            at={0}
            from={{ scale: 0.6 }}
            spring={springs.settle}
            idle={{ kind: "breathe", scale: 1.04, period: 2800 }}
          >
            <ReadyGlow color={r.glow} />
          </Piece>
          {RINGS.map((ring, i) => (
            <Piece
              key={ring.size}
              x={HALO.x}
              y={HALO.y}
              at={LANDS_AT - 120 + i * 80}
              from={{ scale: 0.8 }}
              spring={springs.settle}
              idle={{
                kind: "breathe",
                scale: 1.02,
                period: 2400,
                offset: i * 400,
              }}
            >
              <View
                style={{
                  width: ring.size,
                  height: ring.size,
                  borderRadius: ring.size / 2,
                  borderWidth: 1.5,
                  borderColor: r.ring,
                  opacity: ring.opacity,
                }}
              />
            </Piece>
          ))}

          {CONFETTI.map((bit, i) => (
            <Piece
              key={`${bit.x},${bit.y}`}
              x={bit.x}
              y={bit.y}
              rotate={bit.rotate}
              at={LANDS_AT + (i % 4) * 25}
              from={fromHero(bit.x, bit.y, bit.rotate)}
              spring={springs.pop}
              idle={{ kind: "twinkle", period: 1800 + i * 140, offset: i * 90 }}
            >
              <View
                style={{
                  width: bit.w,
                  height: bit.h,
                  borderRadius: bit.r,
                  backgroundColor: r.confetti[bit.c],
                }}
              />
            </Piece>
          ))}

          {SMALL_COINS.map((coin, i) => (
            <Piece
              key={`${coin.x},${coin.y}`}
              x={coin.x}
              y={coin.y}
              rotate={coin.rotate}
              at={LANDS_AT + 20 + i * 40}
              from={fromHero(coin.x, coin.y, coin.rotate)}
              spring={springs.pop}
              idle={hover(2400 + i * 300, i * 220)}
            >
              <Coin spec={coin} />
            </Piece>
          ))}

          <Piece
            x={HERO_COIN.x}
            y={HERO_COIN.y}
            rotate={HERO_COIN.rotate}
            at={60}
            from={{ y: -260, scale: 0.9, rotate: -14 }}
            spring={springs.bounce}
            idle={hover(3200, 0, 1.5)}
          >
            <Coin spec={HERO_COIN} />
          </Piece>

          <Piece
            x={BOARD.width / 2}
            y={PILL_Y}
            at={LANDS_AT + 160}
            from={{ scale: 0.5, y: 12 }}
            spring={springs.pop}
          >
            <View
              style={[
                styles.pill,
                {
                  backgroundColor: colors.background.card,
                  boxShadow: `0 2px 12px ${r.pillShadow}`,
                },
              ]}
            >
              <View style={[styles.check, { backgroundColor: r.check }]}>
                <Icon icon={Check} size="sm" color={r.onCheck} />
              </View>
              <Text
                allowFontScaling={false}
                style={[styles.pillText, { color: colors.text.primary }]}
              >
                Your plan is ready
              </Text>
            </View>
          </Piece>
        </SlideMotionProvider>
      </View>

      <View style={[styles.copy, { top: (BOARD.height + 56) * k }]}>
        <Rise index={2}>
          <PageHeading
            variant="headlineMediumEmphasized"
            accessibilityLabel={`Your plan is ready. Welcome${name ? `, ${name}` : ""}!`}
            style={styles.centred}
          >
            {name ? `Welcome, ${name}! 🎉` : "Welcome! 🎉"}
          </PageHeading>
          <Text
            variant="bodyLarge"
            tone="secondary"
            style={[styles.centred, styles.subtitle]}
          >
            One last thing: check your plan currency.
          </Text>
        </Rise>
        <Rise index={3}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Plan currency: ${shown.name}`}
            accessibilityHint="Choose another currency"
            onPress={() => setCurrencyOpen(true)}
            disabled={saving}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: colors.background.card,
                borderColor: colors.border.default,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <FlagCircle currency={shown} />
            <View style={styles.cardText}>
              <Text variant="bodyMedium" tone="secondary">
                Plan currency
              </Text>
              <Text variant="bodyLarge" numberOfLines={2}>
                {currencyLabel(shown)}
              </Text>
            </View>
            <Icon icon={ChevronRight} size="md" tone="secondary" />
          </Pressable>
        </Rise>
      </View>

      <CurrencySheet
        isPresented={currencyOpen}
        onDismiss={() => setCurrencyOpen(false)}
        selected={shown.code}
        onPick={setPlanCurrency}
      />

      <BottomActions>
        <FormMessage message={message} />
        <Button
          label="Start planning"
          loading={saving}
          disabled={!planId}
          onPress={() => void start()}
        />
      </BottomActions>
    </View>
  );
}

/** A coin's art in its Figma box, so it turns about the box's centre. */
function Coin({ spec }: { spec: CoinSpec }) {
  const { box, inset, art: Art } = spec;
  return (
    <View style={{ width: box.w, height: box.h }}>
      <View
        style={{
          position: "absolute",
          left: -inset.l * box.w,
          top: -inset.t * box.h,
        }}
      >
        <Art />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    position: "absolute",
    top: 0,
    left: "50%",
    width: BOARD.width,
    height: BOARD.height,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingVertical: space[2],
    paddingLeft: space[2],
    paddingRight: space[4],
    borderRadius: radius.full,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  copy: {
    position: "absolute",
    left: layout.screenPadding,
    right: layout.screenPadding,
    alignItems: "center",
    gap: space[6],
  },
  centred: { textAlign: "center" },
  subtitle: { marginTop: space[2] },
  card: {
    width: 281,
    maxWidth: "100%",
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  cardText: { flex: 1, gap: space[0.5] },
});
