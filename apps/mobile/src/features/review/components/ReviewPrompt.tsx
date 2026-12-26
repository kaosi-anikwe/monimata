// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRouter } from "expo-router";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { HelpCircle } from "@untitledui/icons/HelpCircle";
import { StyleSheet } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { Icon, ListItem, motion } from "@/ui";

import { useReviewCount } from "../api/review";

/** The way into Review from the Transactions tab, while something waits there. */
export function ReviewPrompt() {
  const router = useRouter();
  const count = useReviewCount();
  if (count === 0) return null;
  const title = `${count} to review`;
  const line = "Check MoniMata's predictions";
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={styles.prompt}
    >
      <ListItem
        icon={HelpCircle}
        position="only"
        title={title}
        emphasized
        supporting={line}
        trailing={<Icon icon={ChevronRight} size="md" tone="secondary" />}
        accessibilityLabel={`${title}. ${line}`}
        onPress={() => router.push("/review")}
        testID="review-prompt"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ prompt: { alignSelf: "stretch" } });
