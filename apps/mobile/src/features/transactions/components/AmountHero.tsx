// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ArrowUpRight } from "@untitledui/icons/ArrowUpRight";
import { SwitchHorizontal01 } from "@untitledui/icons/SwitchHorizontal01";
import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { currency as currencyOf } from "@/lib/money/currencies";
import { groupDigits } from "@/lib/money/format";
import {
  Amount,
  Icon,
  Text,
  motion,
  radius,
  space,
  textStyles,
  useTheme,
} from "@/ui";

/** Which way the money goes. */
export type Way = "out" | "in" | "transfer";

const WAY_LABELS: Record<Way, string> = {
  out: "Money out",
  in: "Money in",
  transfer: "Transfer",
};
const SIGNS: Record<Way, string> = { out: "\u2212", in: "+", transfer: "" };
const LONG = 11;

type Props = {
  way: Way;
  currency: string;
  /** As typed, with thousands separated. */
  value: string;
  onChange: (value: string) => void;
  /** Milliunits, for an amount the bank has settled: shown, not typed. */
  settled?: number;
  autoFocus?: boolean;
};

/**
 * The amount, large, and which way it goes. Switching turns the arrow round
 * and changes the sign and colour with it, so money in and money out can't
 * be taken for each other.
 */
export function AmountHero({
  way,
  currency,
  value,
  onChange,
  settled,
  autoFocus = false,
}: Props) {
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const arriving = useSharedValue(way === "in" ? 1 : 0);
  useEffect(() => {
    arriving.set(
      withTiming(way === "in" ? 1 : 0, { duration: motion.duration.base }),
    );
  }, [way, arriving]);

  // Money in's colour fades in over the grey. Blending the two as colours
  // would pass through a brighter green, since its tint is see-through.
  const tint = useAnimatedStyle(() => ({ opacity: arriving.get() }));
  // Up and out of the account; turned half round, down and into it.
  const arrow = useAnimatedStyle(() => ({
    transform: [{ rotate: `${arriving.get() * 180}deg` }],
  }));

  const tone = way === "in" ? "positive" : "primary";
  const colour = colors.text[tone];
  const variant = value.length > LONG ? "headlineSmall" : "displaySmall";
  const symbol = currencyOf(currency).symbol;

  return (
    <Pressable
      onPress={() => input.current?.focus()}
      accessible={false}
      testID="amount-hero"
    >
      <View style={[styles.box, { backgroundColor: colors.background.subtle }]}>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.background.screen },
            tint,
          ]}
        >
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.status.positiveTint },
            ]}
          />
        </Animated.View>
        <View style={styles.way}>
          {way === "transfer" ? (
            <Animated.View
              key="transfer"
              entering={FadeIn.duration(motion.duration.fast)}
            >
              <Icon icon={SwitchHorizontal01} size="md" color={colour} />
            </Animated.View>
          ) : (
            <Animated.View
              key="arrow"
              entering={FadeIn.duration(motion.duration.fast)}
              style={arrow}
            >
              <Icon icon={ArrowUpRight} size="md" color={colour} />
            </Animated.View>
          )}
          <Text variant="labelLarge" tone={tone}>
            {WAY_LABELS[way]}
          </Text>
        </View>
        {settled !== undefined ? (
          <Amount
            amount={settled}
            currency={currency}
            variant="displaySmall"
            tone={tone}
            sign="always"
            maxFontSizeMultiplier={1.3}
          />
        ) : (
          <View style={styles.figure}>
            <Animated.View
              key={way}
              entering={FadeIn.duration(motion.duration.base)}
              exiting={FadeOut.duration(motion.duration.fast)}
            >
              <Text
                variant={variant}
                tone={tone}
                maxFontSizeMultiplier={1.3}
                importantForAccessibility="no"
                accessibilityElementsHidden
              >
                {SIGNS[way]}
                {symbol}
              </Text>
            </Animated.View>
            <View style={styles.field}>
              {/* Android sizes a field a little too narrow for its text and
                  scrolls the first digit away, so this copy sizes it. Empty,
                  it's the "0" too: Android draws a placeholder higher than
                  the text that replaces it. */}
              <Text
                variant={variant}
                tone="secondary"
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={[styles.sizer, value !== "" && styles.unseen]}
              >
                {value || "0"}
              </Text>
              <TextInput
                ref={input}
                value={value}
                onChangeText={(text) => onChange(groupDigits(text))}
                keyboardType="decimal-pad"
                inputMode="decimal"
                autoFocus={autoFocus}
                selectionColor={colors.text.brand}
                maxFontSizeMultiplier={1.3}
                maxLength={16}
                accessibilityLabel={`Amount, ${WAY_LABELS[way].toLowerCase()}`}
                testID="amount-input"
                style={[textStyles[variant], styles.input, { color: colour }]}
              />
            </View>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.lg,
    borderCurve: "continuous",
    overflow: "hidden",
    paddingVertical: space[5],
    paddingHorizontal: space[4],
    alignItems: "center",
    gap: space[2],
  },
  way: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  figure: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
  },
  field: { flexShrink: 1 },
  // Room for the cursor after the last digit.
  sizer: { paddingRight: space[3] },
  unseen: { opacity: 0 },
  input: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    padding: 0,
    margin: 0,
  },
});
