// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BookOpen01 } from "@untitledui/icons/BookOpen01";
import { Play } from "@untitledui/icons/Play";
import { Image, type ImageProps } from "expo-image";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { Icon, radius, useTheme } from "@/ui";

type Props = {
  /** The picture's address. Without one, a book stands in. */
  source: string | null;
  /** Shows until the picture has loaded, or in its place if there isn't one. */
  placeholder?: ImageProps["placeholder"];
  /** Marks a video. */
  plays?: boolean;
  /** The video is on its way, in place of the play sign. */
  loading?: boolean;
  /** `lead` fills the width; `row` is Material's size for one in a list. */
  size: "lead" | "row";
};

/** The 16:9 picture of an article or a video. What it's of is said beside it. */
export function Cover({
  source,
  placeholder,
  plays = false,
  loading = false,
  size,
}: Props) {
  const { colors } = useTheme();
  const lead = size === "lead";
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.base,
        lead ? styles.lead : styles.row,
        { backgroundColor: colors.background.brandTint },
      ]}
    >
      {source ? (
        <Image
          source={source}
          placeholder={placeholder}
          placeholderContentFit="cover"
          contentFit="cover"
          transition={150}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Icon icon={BookOpen01} size={lead ? "xl" : "lg"} tone="brand" />
      )}
      {plays ? (
        <View
          style={[
            lead ? styles.playLead : styles.playRow,
            { backgroundColor: colors.accent.lime },
          ]}
        >
          {loading ? (
            <ActivityIndicator color={colors.text.onAccent} />
          ) : (
            <Icon icon={Play} size={lead ? "lg" : "xs"} tone="onAccent" />
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    aspectRatio: 16 / 9,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderCurve: "continuous",
  },
  lead: { width: "100%", borderRadius: radius.lg },
  row: { width: 114, borderRadius: radius.sm },
  playLead: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  playRow: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
