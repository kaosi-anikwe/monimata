// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useContext, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import {
  ListContainer,
  ListPositionContext,
  ONE_LINE,
  TWO_LINE,
} from "../internal/ListContainer";
import { Text } from "../primitives/Text";
import { sizes, space } from "../tokens";

export type SettingRowProps = {
  title: string;
  /** A line under the title saying what the setting does. */
  description?: string;
  /** Before the title: an icon, where the rows around it have one. */
  leading?: ReactNode;
  /** The control: a Switch, a TimeField, a Menu with a value trigger. */
  control: ReactNode;
  /** Greys the text when the setting has no effect (its switch is off). */
  inactive?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A row in a settings list, looking as its ListGroup does and bare outside
 * one: title and description on the left, its control on the right. Unlike ListRow it isn't one element to
 * screen readers, so the control stays reachable; give the control a label
 * that names the setting.
 */
export function SettingRow({
  title,
  description,
  leading,
  control,
  inactive = false,
  testID,
  style,
}: SettingRowProps) {
  const place = useContext(ListPositionContext);
  const content = (
    <>
      <View style={[styles.text, inactive && styles.inactive]}>
        <Text variant="bodyLarge">{title}</Text>
        {description ? (
          <Text variant="bodyMedium" tone="secondary">
            {description}
          </Text>
        ) : null}
      </View>
      {control}
    </>
  );
  if (place) {
    return (
      <ListContainer
        position={place}
        leading={leading}
        accessible={false}
        testID={testID}
        style={[{ minHeight: description ? TWO_LINE : ONE_LINE }, style]}
      >
        {content}
      </ListContainer>
    );
  }
  return (
    <View testID={testID} style={[styles.row, style]}>
      {leading}
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: sizes.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: space[1.5],
  },
  text: { flex: 1, gap: space[0.5] },
  inactive: { opacity: 0.5 },
});
