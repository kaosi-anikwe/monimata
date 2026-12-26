// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, type TextStyleName } from "../tokens";
import { Text } from "./Text";

export type AvatarSize = keyof typeof sizes.avatar;

export type AvatarProps = {
  /** Full name: the accessibility label, and the initials when there is no photo. */
  name: string;
  uri?: string | null;
  size?: AvatarSize;
  style?: StyleProp<ViewStyle>;
};

const initialsVariant: Record<AvatarSize, TextStyleName> = {
  xs: "labelSmall",
  sm: "labelMedium",
  md: "labelLarge",
  xl: "headlineSmallEmphasized",
};

/** Up to two initials (first and last word); `max` 1 for the smallest avatars. */
export function initials(name: string, max: 1 | 2 = 2): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1 && max === 2
      ? [words[0], words[words.length - 1]]
      : words.slice(0, 1);
  return letters.map((w) => [...w][0]?.toUpperCase() ?? "").join("");
}

/** Round profile photo, falling back to initials on the brand tint. */
export function Avatar({ name, uri, size = "md", style }: AvatarProps) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const px = sizes.avatar[size];
  const showImage = !!uri && !failed;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      style={[
        styles.base,
        { width: px, height: px, backgroundColor: colors.background.brandTint },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text
          variant={initialsVariant[size]}
          tone="brand"
          maxFontSizeMultiplier={1.2}
        >
          {initials(name, size === "xs" ? 1 : 2)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.full,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
