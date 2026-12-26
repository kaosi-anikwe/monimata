// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChevronLeft } from "@untitledui/icons/ChevronLeft";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  IconButton,
  Sheet,
  Text,
  radius,
  selectionFeedback,
  sizes,
  space,
  useTheme,
} from "@/ui";

import {
  longMonthLabel,
  parseMonth,
  shortMonthName,
  toMonth,
  type Month,
} from "../month";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  selected: Month;
  today: Month;
  /** The months that open. */
  first: Month;
  last: Month;
  onSelect: (month: Month) => void;
};

/**
 * The month picker (Figma 74:21437, as a 12-month grid with a year switcher:
 * a plan month needs only month and year). Months outside the plan's range
 * are greyed out.
 */
export function MonthPickerSheet({
  isPresented,
  onDismiss,
  selected,
  today,
  first,
  last,
  onSelect,
}: Props) {
  const { colors } = useTheme();
  const [year, setYear] = useState(() => parseMonth(selected).year);
  // Opening again starts at the year of the month on show.
  const [wasPresented, setWasPresented] = useState(isPresented);
  if (wasPresented !== isPresented) {
    setWasPresented(isPresented);
    if (isPresented) setYear(parseMonth(selected).year);
  }
  const firstYear = parseMonth(first).year;
  const lastYear = parseMonth(last).year;
  const months = Array.from({ length: 12 }, (_, index) => toMonth(year, index));
  // On the last year it opens, say why the picker goes no further.
  const atLastYear = year >= lastYear;

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Choose a month"
      testID="month-picker"
    >
      <View style={styles.body}>
        <View style={[styles.panel, { borderColor: colors.border.default }]}>
          <View style={styles.years}>
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel={`Show ${year - 1}`}
              disabled={year <= firstYear}
              onPress={() => setYear(year - 1)}
            />
            <Text variant="titleLarge" accessibilityRole="header">
              {year}
            </Text>
            <IconButton
              icon={ChevronRight}
              accessibilityLabel={`Show ${year + 1}`}
              disabled={year >= lastYear}
              onPress={() => setYear(year + 1)}
            />
          </View>
          <View style={styles.grid}>
            {months.map((month, index) => {
              const isOpen = month >= first && month <= last;
              const isSelected = month === selected;
              const isToday = month === today;
              return (
                <Pressable
                  key={month}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isToday
                      ? `${longMonthLabel(month)}, this month`
                      : longMonthLabel(month)
                  }
                  accessibilityState={{
                    selected: isSelected,
                    disabled: !isOpen,
                  }}
                  disabled={!isOpen}
                  onPress={() => {
                    selectionFeedback();
                    onSelect(month);
                  }}
                  style={styles.cell}
                  testID={`month-${month}`}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.month,
                        isSelected && { backgroundColor: colors.accent.brand },
                        pressed &&
                          !isSelected && {
                            backgroundColor: colors.background.subtle,
                          },
                      ]}
                    >
                      <Text
                        variant={
                          isSelected ? "bodyLargeEmphasized" : "bodyLarge"
                        }
                        tone={
                          !isOpen
                            ? "secondary"
                            : isSelected
                              ? "onInverse"
                              : "primary"
                        }
                        style={!isOpen && styles.closed}
                      >
                        {shortMonthName(index)}
                      </Text>
                      {isToday && (
                        <View
                          style={[
                            styles.todayDot,
                            {
                              backgroundColor: isSelected
                                ? colors.accent.lime
                                : colors.accent.brandBright,
                            },
                          ]}
                        />
                      )}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
        {atLastYear && (
          <Text variant="bodyMedium" tone="secondary" style={styles.hint}>
            Months after {longMonthLabel(last)} open when you plan ahead.
          </Text>
        )}
      </View>
    </Sheet>
  );
}

const DOT = 6;

const styles = StyleSheet.create({
  body: { gap: space[4] },
  panel: {
    borderWidth: 1,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    padding: space[3],
    gap: space[3],
  },
  years: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space[2] },
  cell: { width: "33.333%", alignItems: "center" },
  month: {
    minWidth: sizes.touchTarget * 1.5,
    minHeight: sizes.touchTarget,
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  todayDot: {
    position: "absolute",
    bottom: space[1],
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
  closed: { opacity: 0.5 },
  hint: { textAlign: "center" },
});
