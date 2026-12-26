// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "../theme/ThemeProvider";

/** 1pt rule between rows in a card. */
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no"
      style={[
        {
          height: 1,
          alignSelf: "stretch",
          backgroundColor: colors.border.default,
        },
        style,
      ]}
    />
  );
}
