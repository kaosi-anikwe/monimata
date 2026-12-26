// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Nudge } from "@monimata/shared-types";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  ListItem,
  Text,
  motion,
  space,
  useTheme,
  type ListPosition,
} from "@/ui";

import { timeLabel } from "../day";
import { nudgeIcon } from "../icons";

type Props = {
  nudge: Nudge;
  /** The plan it's about, for a user with several. */
  planName?: string;
  position: ListPosition;
  onPress: () => void;
};

/**
 * One nudge or update: its icon, title, message and time. Unread ones have
 * a dot beside the time and a bolder title; the dot shrinks away when it's
 * read, here or by Mark all as read. A message longer than two lines is read
 * in full where a tap leads. With several plans, the plan's name is over it.
 */
export function NudgeRow({ nudge, planName, position, onPress }: Props) {
  const unread = !nudge.is_opened;
  const time = timeLabel(new Date(nudge.created_at));
  const title = nudge.title ?? nudge.message;
  const message = nudge.title ? nudge.message : null;
  return (
    <ListItem
      icon={nudgeIcon(nudge)}
      position={position}
      overline={planName}
      title={title}
      emphasized={unread}
      titleLines={message ? 1 : 3}
      supporting={message}
      supportingLines={2}
      accessibilityLabel={[
        unread ? "Unread" : null,
        planName,
        title,
        message,
        time,
      ]
        .filter(Boolean)
        .join(", ")}
      trailing={
        <View style={styles.meta}>
          <UnreadDot unread={unread} />
          <Text variant="labelSmall" tone="secondary">
            {time}
          </Text>
        </View>
      }
      onPress={onPress}
      testID={`nudge-${nudge.id}`}
    />
  );
}

const DOT = 8;

function UnreadDot({ unread }: { unread: boolean }) {
  const { colors } = useTheme();
  const shown = useSharedValue(unread ? 1 : 0);
  useEffect(() => {
    shown.set(withTiming(unread ? 1 : 0, { duration: motion.duration.base }));
  }, [unread, shown]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    width: DOT * shown.get(),
    transform: [{ scale: shown.get() }],
  }));
  return (
    <Animated.View
      testID={unread ? "unread-dot" : undefined}
      style={[
        styles.dot,
        { backgroundColor: colors.accent.brandBright },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    // Centres the time on the title's line.
    paddingTop: 3,
  },
  dot: { height: DOT, borderRadius: DOT / 2 },
});
