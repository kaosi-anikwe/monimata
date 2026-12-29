// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Tag01 } from "@untitledui/icons/Tag01";
import { useRouter } from "expo-router";
import { StyleSheet } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { ListItem, motion } from "@/ui";

import { useHistoryCount } from "../api/review";

/**
 * The way to sorting what was spent before the plan began, while any of it has
 * no category. It pays off at once: the reports then say where months of money
 * went. `accountId` offers it only for what one account has.
 */
export function SortHistoryPrompt({ accountId }: { accountId?: string }) {
  const router = useRouter();
  const count = useHistoryCount(accountId);
  if (count === 0) return null;
  const title =
    count === 1 ? "Sort 1 past transaction" : `Sort ${count} past transactions`;
  const line = "See where your money went before you started here";
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={styles.prompt}
    >
      <ListItem
        icon={Tag01}
        position="only"
        title={title}
        supporting={line}
        supportingLines={2}
        accessibilityLabel={`${title}. ${line}`}
        onPress={() => router.push("/sort-history")}
        testID="sort-history"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ prompt: { alignSelf: "stretch" } });
