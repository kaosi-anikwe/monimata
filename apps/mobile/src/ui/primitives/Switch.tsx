// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Host, Switch as NativeSwitch } from "@expo/ui";

import { useTheme } from "../theme/ThemeProvider";

export type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Read by screen readers. Show visible text beside the switch separately. */
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
};

/**
 * Native toggle: SwiftUI on iOS, Material 3 on Android. The brand lime is
 * passed as the Host seed colour, which iOS applies as the tint and Android
 * uses to generate its Material palette.
 */
export function Switch({
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
  testID,
}: SwitchProps) {
  const { scheme, colors } = useTheme();
  return (
    <Host
      matchContents
      colorScheme={scheme}
      seedColor={colors.accent.lime}
      accessibilityLabel={accessibilityLabel}
    >
      <NativeSwitch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        testID={testID}
      />
    </Host>
  );
}
