// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Eye } from "@untitledui/icons/Eye";
import { EyeOff } from "@untitledui/icons/EyeOff";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";

import {
  toggleAmountsHidden,
  useAmountsHidden,
} from "@/lib/preferences/amounts";

import { sizes } from "../tokens";
import { Icon } from "./Icon";

export type HideAmountsProps = { style?: StyleProp<ViewStyle> };

/**
 * The eye beside a screen's main figure, or its title when it has none. There
 * is one setting: it hides every amount in the app, wherever it's turned on.
 * In a header it's `useHideAmountsAction`.
 */
export function HideAmounts({ style }: HideAmountsProps) {
  const hidden = useAmountsHidden((state) => state.hidden);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: hidden }}
      accessibilityLabel="Hide amounts"
      onPress={toggleAmountsHidden}
      hitSlop={(sizes.touchTarget - sizes.icon.md) / 2}
      style={({ pressed }) => [pressed && { opacity: 0.6 }, style]}
      testID="hide-amounts"
    >
      <Icon icon={hidden ? EyeOff : Eye} size="md" tone="secondary" />
    </Pressable>
  );
}
