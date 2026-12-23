import { ArrowUpRight } from "@untitledui/icons/ArrowUpRight";
import { SwitchHorizontal01 } from "@untitledui/icons/SwitchHorizontal01";
import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { currency as currencyOf } from "@/lib/money/currencies";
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

import { groupDigits } from "../describe";

/** Which way the money goes. */
export type Way = "out" | "in" | "transfer";

const WAY_LABELS: Record<Way, string> = {
  out: "Money out",
  in: "Money in",
  transfer: "Transfer",
};
const SIGNS: Record<Way, string> = { out: "\u2212", in: "+", transfer: "" };
const PLACES: Record<Way, number> = { out: 0, in: 1, transfer: 2 };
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
  const place = useSharedValue(PLACES[way]);
  useEffect(() => {
    place.set(withTiming(PLACES[way], { duration: motion.duration.base }));
  }, [way, place]);

  const tints = [
    colors.background.subtle,
    colors.status.positiveTint,
    colors.background.subtle,
  ];
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(place.get(), [0, 1, 2], tints),
  }));
  // Up and out of the account; turned half round, down and into it.
  const arrow = useAnimatedStyle(() => ({
    transform: [{ rotate: `${Math.min(1, place.get()) * 180}deg` }],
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
      <Animated.View style={[styles.box, box]}>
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
                  scrolls the first digit away, so this copy sizes it. */}
              <Text
                variant={variant}
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={styles.sizer}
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
                placeholder="0"
                placeholderTextColor={colors.text.secondary}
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
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.lg,
    borderCurve: "continuous",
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
  sizer: { opacity: 0, paddingRight: space[3] },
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
