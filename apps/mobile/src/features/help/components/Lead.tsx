// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { space, Text } from "@/ui";

import { Cover } from "./Cover";

type Props = Omit<ComponentProps<typeof Cover>, "size"> & {
  title: string;
  /** What it's about, in a sentence or two. */
  body?: string | null;
  /** How long it takes ("4 min read"). */
  meta?: string;
  onPress: () => void;
  testID?: string;
};

/** The article or video a tab opens with, large. */
export function Lead({ title, body, meta, onPress, testID, ...cover }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, meta, body].filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [styles.lead, pressed && styles.pressed]}
      testID={testID}
    >
      <Cover {...cover} size="lead" />
      <View style={styles.words}>
        <Text variant="titleLargeEmphasized">{title}</Text>
        {body ? <Text tone="secondary">{body}</Text> : null}
        {meta ? (
          <Text variant="labelMedium" tone="secondary">
            {meta}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lead: { gap: space[3] },
  pressed: { opacity: 0.6 },
  words: { gap: space[1.5] },
});
