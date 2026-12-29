// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * "You're not alone" (Figma 45:7431): a speech bubble among rings, avatars
 * and stickers, between the first questions and "Let's build your plan".
 *
 * The design's bubble holds a sample customer quote. MoniMata has no
 * customers to quote yet, so the bubble speaks in MoniMata's own voice
 * and claims nothing about anyone.
 *
 * The art is laid out on Figma's 402 pt board and scaled to the screen;
 * each part enters and idles like the intro's illustrations.
 */
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { Button, fonts, layout, Text, useTheme } from "@/ui";

import { PageHeading } from "../components/PageHeading";
import { BottomActions } from "../components/QuestionPage";
import { Piece, SlideMotionProvider, type Idle } from "../intro/motion";
import { Rise, usePageMotion } from "../stage/enter";
import { fit, springs, type Frame } from "../stage/poses";
import { goTo } from "../store";

export const PROOF = {
  quote:
    "Running out of money unexpectedly is common. Giving every naira a job is how you stop it.",
  byline: "Why we built MoniMata 💚",
};

/** The board: Figma's frame, from the top of the largest ring. */
const BOARD = { width: 402, top: 48, height: 584 };
const CENTRE = { x: 201, y: 340 };
const RINGS = [
  { size: 224, opacity: 1 },
  { size: 344, opacity: 1 },
  { size: 464, opacity: 1 },
  { size: 584, opacity: 0.35 },
];
const BUBBLE = { width: 254.92, height: 206.49, body: 179.84, radius: 38.41 };

const bob = (period: number, offset = 0, tilt = 2): Idle => ({
  kind: "bob",
  travel: 4,
  tilt,
  period,
  offset,
});

export function SocialProofPage({ frame }: { frame: Frame }) {
  const { colors } = useTheme();
  const page = usePageMotion();
  const { k, ky } = fit(frame);
  const p = colors.onboarding.proof;

  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        accessible
        accessibilityLabel={`${PROOF.quote} ${PROOF.byline}`}
        style={[
          styles.board,
          {
            top: BOARD.top * ky,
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
          {RINGS.map((ring, i) => (
            <Piece
              key={ring.size}
              x={CENTRE.x}
              y={CENTRE.y - BOARD.top}
              at={i * 60}
              from={{ scale: 0.85 }}
              spring={springs.settle}
              idle={{
                kind: "breathe",
                scale: 1.02,
                period: 2400,
                offset: i * 300,
              }}
            >
              <View
                style={{
                  width: ring.size,
                  height: ring.size,
                  borderRadius: ring.size / 2,
                  borderWidth: 1.5,
                  borderColor: p.ring,
                  opacity: ring.opacity,
                }}
              />
            </Piece>
          ))}

          <Piece
            x={201.12}
            y={338.79 - BOARD.top}
            rotate={-6}
            at={120}
            from={{ scale: 0.6, rotate: 6, y: 20 }}
            idle={bob(3200, 0, 0.6)}
          >
            <Bubble colors={p.bubble} />
            <View style={styles.quote}>
              <Text
                allowFontScaling={false}
                style={[styles.quoteText, { color: p.onBubble }]}
              >
                {`“${PROOF.quote}”`}
              </Text>
              <Text
                allowFontScaling={false}
                style={[styles.byline, { color: p.onBubbleMuted }]}
              >
                {PROOF.byline}
              </Text>
            </View>
          </Piece>

          {AVATARS.map((avatar, i) => (
            <Piece
              key={avatar.emoji}
              x={avatar.x}
              y={avatar.y - BOARD.top}
              at={320 + i * 70}
              from={{ scale: 0 }}
              idle={bob(2200 + i * 300, i * 250)}
            >
              <Avatar
                emoji={avatar.emoji}
                size={avatar.size}
                border={avatar.border}
                gradient={p.avatars[i]}
                outline={p.outline}
              />
            </Piece>
          ))}

          <Piece
            x={115.96}
            y={179.59 - BOARD.top}
            rotate={-14}
            at={560}
            from={{ scale: 0, rotate: -30 }}
            idle={bob(2600, 200, 3)}
          >
            <CalendarSticker />
          </Piece>
          <Piece
            x={287.9}
            y={222.31 - BOARD.top}
            rotate={12}
            at={620}
            from={{ scale: 0, rotate: 30 }}
            idle={bob(2800, 400, 3)}
          >
            <Sticker emoji="🏠" size={45.4} />
          </Piece>
          <Piece
            x={312.19}
            y={435.65 - BOARD.top}
            at={680}
            from={{ scale: 0, rotate: -20 }}
            idle={bob(2400, 100, 4)}
          >
            <Sticker emoji="🎉" size={57.6} />
          </Piece>
        </SlideMotionProvider>
      </View>

      <Rise index={2} style={[styles.titleRow, { top: 620 * ky }]}>
        <PageHeading variant="headlineLargeEmphasized" style={styles.title}>
          You’re not alone
        </PageHeading>
      </Rise>

      <BottomActions>
        <Button label="Continue" onPress={() => goTo("letsBuild")} />
      </BottomActions>
    </View>
  );
}

const AVATARS = [
  { emoji: "👨🏾", x: 325.97, y: 166.57, size: 36.06, border: 2.67 },
  { emoji: "👩🏾‍🦱", x: 67.55, y: 250.38, size: 42.89, border: 2.45 },
  { emoji: "👨🏿‍💼", x: 338.19, y: 316.73, size: 35.62, border: 2.16 },
  { emoji: "👩🏿", x: 97.24, y: 458.16, size: 53.52, border: 2.33 },
];

/** The bubble from Figma's vector: a rounded box with a tail bottom left. */
function Bubble({ colors }: { colors: readonly string[] }) {
  return (
    <View style={styles.bubble}>
      <View style={styles.bubbleShadow} />
      <Svg
        width={BUBBLE.width}
        height={BUBBLE.height}
        viewBox={`0 0 ${BUBBLE.width} ${BUBBLE.height}`}
      >
        <Defs>
          <LinearGradient
            id="bubble"
            x1={36.42}
            y1={29.5}
            x2={180.7}
            y2={207.62}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset={0} stopColor={colors[0]} />
            <Stop offset={0.5} stopColor={colors[1]} />
            <Stop offset={1} stopColor={colors[2]} />
          </LinearGradient>
        </Defs>
        <Path
          d="M216.51 0C237.72 0 254.92 17.2 254.92 38.41V141.43C254.92 162.64 237.72 179.84 216.51 179.84H75.43C63.05 200.21 38.92 210.32 13.1 205.16C25.07 199.17 31.3 191.54 32.9 179.45C14.3 176.77 0 160.77 0 141.43V38.41C0 17.2 17.2 0 38.41 0H216.51Z"
          fill="url(#bubble)"
        />
      </Svg>
    </View>
  );
}

function Avatar({
  emoji,
  size,
  border,
  gradient,
  outline,
}: {
  emoji: string;
  size: number;
  border: number;
  gradient: readonly string[];
  outline: string;
}) {
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: border,
          borderColor: outline,
          experimental_backgroundImage: `linear-gradient(135deg, ${gradient[0]} 14%, ${gradient[1]} 86%)`,
        },
      ]}
    >
      {/* The face sits low and the circle crops it, as in the design. */}
      <Text
        allowFontScaling={false}
        style={{
          position: "absolute",
          left: size * 0.157,
          top: size * 0.355,
          fontSize: size * 0.685,
          lineHeight: size * 0.82,
        }}
      >
        {emoji}
      </Text>
    </View>
  );
}

/** A calendar page torn off on the 20th. */
function CalendarSticker() {
  const { colors } = useTheme();
  const p = colors.onboarding.proof;
  return (
    <View
      style={[
        styles.calendar,
        { backgroundColor: p.stickerFace, borderColor: p.stickerFace },
      ]}
    >
      <View
        style={[
          styles.calendarTop,
          {
            experimental_backgroundImage: `linear-gradient(163deg, ${p.stickerTop[0]} 14%, ${p.stickerTop[1]} 86%)`,
          },
        ]}
      />
      <Text
        allowFontScaling={false}
        style={[styles.calendarDay, { color: p.stickerText }]}
      >
        20
      </Text>
    </View>
  );
}

/** An emoji with a white sticker edge. */
function Sticker({ emoji, size }: { emoji: string; size: number }) {
  const { colors } = useTheme();
  return (
    <Text
      allowFontScaling={false}
      style={{
        fontSize: size,
        lineHeight: size * 1.2,
        textShadowColor: colors.onboarding.proof.outline,
        textShadowRadius: 3,
      }}
    >
      {emoji}
    </Text>
  );
}

const styles = StyleSheet.create({
  board: {
    position: "absolute",
    left: "50%",
    width: BOARD.width,
    height: BOARD.height,
  },
  bubble: { width: BUBBLE.width, height: BUBBLE.height },
  // The body's shadow (Figma: 0 21 38, 28%). The tail goes without.
  bubbleShadow: {
    position: "absolute",
    left: 0,
    top: 0,
    width: BUBBLE.width,
    height: BUBBLE.body,
    borderRadius: BUBBLE.radius,
    boxShadow: "0px 21px 38px rgba(13, 46, 20, 0.28)",
  },
  // Figma: the quote is 218 wide, centred on the bubble's body.
  quote: {
    position: "absolute",
    left: (BUBBLE.width - 218.25) / 2,
    top: 0,
    width: 218.25,
    height: BUBBLE.body,
    justifyContent: "center",
    gap: 12.2,
  },
  quoteText: {
    fontFamily: fonts.regular,
    fontSize: 16.6,
    lineHeight: 21.9,
  },
  byline: {
    fontFamily: fonts.medium,
    fontSize: 12.2,
    lineHeight: 16.7,
  },
  avatar: {
    overflow: "hidden",
    boxShadow: "0px 7px 14px rgba(13, 46, 20, 0.24)",
  },
  calendar: {
    width: 39.49,
    height: 40.8,
    borderRadius: 9.21,
    borderWidth: 2.63,
    overflow: "hidden",
    boxShadow: "0px 8px 13px rgba(13, 46, 20, 0.24)",
  },
  calendarTop: { height: 11.85 - 2.63 },
  calendarDay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 9.5,
    textAlign: "center",
    fontFamily: fonts.bold,
    fontSize: 19.7,
    lineHeight: 24,
  },
  titleRow: {
    position: "absolute",
    left: layout.screenPadding,
    right: layout.screenPadding,
  },
  title: { textAlign: "center" },
});
