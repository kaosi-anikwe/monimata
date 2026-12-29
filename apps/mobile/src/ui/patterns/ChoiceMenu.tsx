// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChevronSelectorVertical } from "@untitledui/icons/ChevronSelectorVertical";
import { StyleSheet, View } from "react-native";

import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { space } from "../tokens";
import { Menu } from "./Menu";

export type ChoiceMenuProps<T extends string> = {
  value: T;
  /** `short` is shown on the control once chosen, when `label` is too long for it. */
  options: readonly { value: T; label: string; short?: string }[];
  onChange: (value: T) => void;
  /** Names the setting for screen readers ("Daily limit"); the choice is added. */
  accessibilityLabel: string;
  testID?: string;
};

/**
 * One choice from a short list, as a settings row's control: the chosen
 * option and a ⇅ chevron, opening the platform's menu with a check beside it
 * (SwiftUI's menu picker look on iOS, Material's dropdown on Android).
 */
export function ChoiceMenu<T extends string>({
  value,
  options,
  onChange,
  accessibilityLabel,
  testID,
}: ChoiceMenuProps<T>) {
  const chosen = options.find((option) => option.value === value);
  return (
    <Menu
      accessibilityLabel={`${accessibilityLabel}, ${chosen?.label ?? ""}`}
      sections={[
        {
          items: options.map((option) => ({
            id: option.value,
            title: option.label,
            checked: option.value === value,
          })),
        },
      ]}
      onSelect={(id) => {
        if (id !== value) onChange(id as T);
      }}
      trigger={<ChoiceValue label={chosen?.short ?? chosen?.label} />}
      testID={testID}
    />
  );
}

/** The chosen option and its ⇅, as a settings row's control. */
export function ChoiceValue({ label }: { label: string | undefined }) {
  return (
    <View style={styles.trigger}>
      <Text variant="bodyMedium" tone="secondary" numberOfLines={1}>
        {label}
      </Text>
      <Icon icon={ChevronSelectorVertical} size="sm" tone="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingVertical: space[2],
  },
});
