// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Plus } from "@untitledui/icons/Plus";
import { XClose } from "@untitledui/icons/XClose";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";

import { parseAmount, typedAmount } from "@/lib/money/format";
import {
  Amount,
  AmountField,
  Button,
  IconButton,
  SelectField,
  Text,
  motion,
  space,
} from "@/ui";

export type Line = {
  key: string;
  categoryId: string | null;
  text: string;
  /** Kept from an earlier split; the form has no field for it. */
  memo?: string;
};

let lineKey = 0;
export const newLine = (
  categoryId: string | null = null,
  amount?: number,
): Line => ({
  key: `line-${++lineKey}`,
  categoryId,
  text: amount ? typedAmount(amount) : "",
});

/** What the lines don't cover yet, in milliunits; negative when they pass it. */
export function leftToSplit(
  lines: readonly Line[],
  total: number,
  currency: string,
): number {
  return lines.reduce(
    (left, line) => left - (parseAmount(line.text, currency) ?? 0),
    total,
  );
}

/** Whether the lines can be saved: each filled in, together the whole amount. */
export function linesReady(
  lines: readonly Line[],
  total: number,
  currency: string,
): boolean {
  return (
    lines.length >= 2 &&
    total > 0 &&
    lines.every((l) => l.categoryId && parseAmount(l.text, currency)) &&
    leftToSplit(lines, total, currency) === 0
  );
}

type Props = {
  lines: readonly Line[];
  onChange: (lines: Line[]) => void;
  total: number;
  currency: string;
  names: Map<string, string>;
  onPickCategory: (line: Line) => void;
  /** Back to one category. */
  onJoin: () => void;
};

/** A split's lines, and what's left to split until it reaches zero. */
export function SplitLines({
  lines,
  onChange,
  total,
  currency,
  names,
  onPickCategory,
  onJoin,
}: Props) {
  const left = leftToSplit(lines, total, currency);
  const edit = (key: string, text: string) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, text } : l)));

  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      style={styles.box}
      testID="split-lines"
    >
      <View style={styles.head}>
        <Text variant="titleMedium" accessibilityRole="header">
          Split
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onJoin}
          hitSlop={space[3]}
          testID="split-join"
        >
          <Text variant="labelLarge" tone="brand">
            Use one category
          </Text>
        </Pressable>
      </View>
      {lines.map((line, i) => {
        const amount = parseAmount(line.text, currency);
        return (
          <Animated.View
            key={line.key}
            entering={FadeIn.duration(motion.duration.base)}
            exiting={FadeOut.duration(motion.duration.fast)}
            layout={LinearTransition.duration(motion.duration.base)}
            style={styles.line}
          >
            <View style={styles.fields}>
              <SelectField
                label={`Category ${i + 1}`}
                value={line.categoryId ? names.get(line.categoryId) : undefined}
                placeholder="Choose"
                onPress={() => onPickCategory(line)}
                testID={`split-category-${i}`}
              />
              <AmountField
                label={`Amount ${i + 1}`}
                value={line.text}
                onChangeText={(text) => edit(line.key, text)}
                placeholder="0"
                testID={`split-amount-${i}`}
              />
              {left > 0 && left < total && !amount ? (
                <Button
                  label="Put the rest here"
                  variant="secondary"
                  size="sm"
                  onPress={() => edit(line.key, typedAmount(left))}
                  style={styles.rest}
                  testID={`split-rest-${i}`}
                />
              ) : null}
            </View>
            {lines.length > 2 ? (
              <IconButton
                icon={XClose}
                accessibilityLabel={`Remove line ${i + 1}`}
                onPress={() =>
                  onChange(lines.filter((l) => l.key !== line.key))
                }
                testID={`split-remove-${i}`}
              />
            ) : null}
          </Animated.View>
        );
      })}
      <View style={styles.foot}>
        <Text
          tone={left < 0 ? "danger" : "secondary"}
          accessibilityLiveRegion="polite"
          style={styles.flex}
          testID="split-left"
        >
          {left === 0 && total > 0 ? (
            "All of it is split"
          ) : (
            <>
              <Amount
                amount={Math.abs(left)}
                currency={currency}
                tone={left < 0 ? "danger" : "secondary"}
              />
              {left < 0 ? " too much" : " left to split"}
            </>
          )}
        </Text>
        <Button
          label="Add a line"
          icon={Plus}
          variant="secondary"
          size="sm"
          onPress={() => onChange([...lines, newLine()])}
          testID="split-add"
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space[4] },
  flex: { flex: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
  },
  line: { flexDirection: "row", alignItems: "center", gap: space[3] },
  fields: { flex: 1, gap: space[2] },
  rest: { alignSelf: "flex-start" },
  foot: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
