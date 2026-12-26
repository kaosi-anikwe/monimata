// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Avatar, type AvatarSize } from "../primitives/Avatar";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes } from "../tokens";

export type AvatarStackProps = {
  people: readonly { name: string; uri?: string | null }[];
  /** Avatars shown before "+N". */
  max?: number;
  size?: AvatarSize;
  style?: StyleProp<ViewStyle>;
};

const RING = 1.5;

/** Overlapping avatars of plan members ("Plan people"). */
export function AvatarStack({
  people,
  max = 3,
  size = "xs",
  style,
}: AvatarStackProps) {
  const { colors } = useTheme();
  const px = sizes.avatar[size];
  const overlap = -Math.round(px * 0.42);
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  const ring = {
    borderWidth: RING,
    borderColor: colors.background.card,
    borderRadius: radius.full,
  };
  const names = people.map((p) => p.name).join(", ");

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${people.length} members: ${names}`}
      style={[styles.row, style]}
    >
      {shown.map((p, i) => (
        <View
          key={`${p.name}-${i}`}
          importantForAccessibility="no-hide-descendants"
          style={[ring, i > 0 && { marginLeft: overlap }]}
        >
          <Avatar name={p.name} uri={p.uri} size={size} />
        </View>
      ))}
      {extra > 0 && (
        <View
          style={[
            ring,
            styles.extra,
            {
              marginLeft: overlap,
              width: px + RING * 2,
              height: px + RING * 2,
              backgroundColor: colors.background.subtle,
            },
          ]}
        >
          <Text
            variant="labelSmall"
            tone="secondary"
            maxFontSizeMultiplier={1.2}
          >
            +{extra}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  extra: { alignItems: "center", justifyContent: "center" },
});
