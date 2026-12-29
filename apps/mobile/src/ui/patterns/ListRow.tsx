// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Check } from "@untitledui/icons/Check";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { LinkExternal01 } from "@untitledui/icons/LinkExternal01";
import { useContext, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useStacked } from "../hooks/useStacked";
import { FeedbackPressable } from "../internal/FeedbackPressable";
import {
  ListContainer,
  ListPositionContext,
  ONE_LINE,
  TWO_LINE,
  type ListPosition,
} from "../internal/ListContainer";
import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { sizes, space } from "../tokens";

export type ListRowProps = {
  title: string;
  /** Second line: a string, or a node for "Groceries · Uncleared". */
  subtitle?: ReactNode;
  /** Usually an IconTile, ProgressRing or Avatar. */
  leading?: ReactNode;
  /** Usually an Amount or Badge. */
  trailing?: ReactNode;
  /**
   * `chevron` for navigation rows, `external` for ones that leave the app,
   * `check` for the selected row in a picker.
   */
  accessory?: "chevron" | "external" | "check";
  /**
   * Tinted, as the chosen or pointed-out one. A `check` row always is, but on
   * a sheet, where the check alone says so.
   */
  selected?: boolean;
  /** Its place in its group, where a FlatList lays the rows out. */
  position?: ListPosition;
  onPress?: () => void;
  /** Defaults to all the row's text, amounts as they're spoken. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A row of details, settings or choices: leading tile, title and subtitle,
 * trailing value. In a ListGroup it's a contained row, or a plain one with
 * hairlines on a sheet; elsewhere (a card with more than a list in it) it has
 * neither. Pressable when
 * given `onPress`; it reads as one element to screen readers.
 */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  accessory,
  selected = accessory === "check",
  position,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ListRowProps) {
  const inGroup = useContext(ListPositionContext);
  const place = position ?? inGroup;
  // At large text the trailing value goes under the text, so neither the
  // title nor an amount breaks mid-word in a narrow column.
  const stacked = useStacked();
  const content = (
    <>
      <View style={styles.text}>
        <Text variant="bodyLarge">{title}</Text>
        {typeof subtitle === "string" ? (
          <Text variant="bodyMedium" tone="secondary">
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
        {stacked && trailing ? (
          <View style={styles.under}>{trailing}</View>
        ) : null}
      </View>
      {stacked || !trailing ? null : <View>{trailing}</View>}
      {accessory === "chevron" && (
        <Icon icon={ChevronRight} size="md" tone="secondary" />
      )}
      {accessory === "external" && (
        <Icon icon={LinkExternal01} size="md" tone="secondary" />
      )}
      {accessory === "check" && <Icon icon={Check} size="md" tone="brand" />}
    </>
  );

  // With an amount or anything else beside the text, the row is left to read
  // out all it holds, or that would be missing.
  const plain = !trailing && (!subtitle || typeof subtitle === "string");
  const label =
    accessibilityLabel ??
    (plain ? [title, subtitle].filter(Boolean).join(", ") : undefined);

  if (place) {
    return (
      <ListPositionContext.Provider value={place}>
        <ListContainer
          position={place}
          selected={selected}
          leading={leading}
          onPress={onPress}
          accessibilityLabel={onPress ? label : accessibilityLabel}
          accessibilityHint={accessibilityHint}
          testID={testID}
          style={[{ minHeight: subtitle ? TWO_LINE : ONE_LINE }, style]}
        >
          {content}
        </ListContainer>
      </ListPositionContext.Provider>
    );
  }
  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={[styles.row, style]}
      >
        {leading}
        {content}
      </View>
    );
  }
  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected ? { selected } : undefined}
      pressedScale={1}
      pressedOpacity={0.6}
      onPress={onPress}
      testID={testID}
      style={[styles.row, style]}
    >
      {leading}
      {content}
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: sizes.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2.5],
    paddingVertical: space[1],
  },
  text: { flex: 1, gap: space[0.5] },
  under: { alignSelf: "flex-start" },
});
