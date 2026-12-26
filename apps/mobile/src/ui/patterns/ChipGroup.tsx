// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Chip } from "../primitives/Chip";
import type { UntitledIcon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { space } from "../tokens";

export type ChipOption<T extends string> = {
  value: T;
  label: string;
  emoji?: string;
  icon?: UntitledIcon;
  count?: number;
  testID?: string;
};

type Common<T extends string> = {
  options: readonly ChipOption<T>[];
  /** Visible group label; also names the group for screen readers. */
  label?: string;
  /** Required when there is no visible label. */
  accessibilityLabel?: string;
  /** How the chips look selected; see `Chip`. */
  appearance?: "fill" | "tint";
  style?: StyleProp<ViewStyle>;
};

export type ChipGroupProps<T extends string> = Common<T> &
  (
    | { multiple?: false; value: T | null; onChange: (value: T) => void }
    | { multiple: true; value: readonly T[]; onChange: (value: T[]) => void }
  );

/** Wrapping group of chips with single or multiple selection. */
export function ChipGroup<T extends string>(props: ChipGroupProps<T>) {
  const { options, label, accessibilityLabel, appearance, style } = props;
  const isSelected = (v: T) =>
    props.multiple ? props.value.includes(v) : props.value === v;

  const toggle = (v: T) => {
    if (props.multiple) {
      props.onChange(
        props.value.includes(v)
          ? props.value.filter((x) => x !== v)
          : [...props.value, v],
      );
    } else {
      props.onChange(v);
    }
  };

  return (
    <View style={[styles.group, style]}>
      {label ? <Text variant="titleSmall">{label}</Text> : null}
      <View
        accessibilityRole={props.multiple ? undefined : "radiogroup"}
        accessibilityLabel={accessibilityLabel ?? label}
        style={styles.chips}
      >
        {options.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            emoji={o.emoji}
            icon={o.icon}
            count={o.count}
            testID={o.testID}
            role={props.multiple ? "checkbox" : "radio"}
            appearance={appearance}
            selected={isSelected(o.value)}
            onPress={() => toggle(o.value)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[3] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
