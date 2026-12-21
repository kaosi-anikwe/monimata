import type { Nudge } from "@monimata/shared-types";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { IconTile, Text, layout, motion, space, useTheme } from "@/ui";

import { timeLabel } from "../day";
import { nudgeIcon } from "../icons";

type Props = {
  nudge: Nudge;
  onPress: () => void;
};

/**
 * One nudge or update: its icon, title, message and time. Unread ones have
 * a dot beside the time and a bolder title; the dot shrinks away when it's
 * read, here or by Mark all as read.
 */
export function NudgeRow({ nudge, onPress }: Props) {
  const { colors } = useTheme();
  const unread = !nudge.is_opened;
  const time = timeLabel(new Date(nudge.created_at));
  const title = nudge.title ?? nudge.message;
  const message = nudge.title ? nudge.message : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[unread ? "Unread" : null, title, message, time]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      testID={`nudge-${nudge.id}`}
      // The background stays opaque while pressed, and only the content dims:
      // a swipe starts as a press, and a see-through row would flash the
      // swipe's red through it.
      style={[styles.row, { backgroundColor: colors.background.screen }]}
    >
      {({ pressed }) => (
        <View style={[styles.content, pressed && styles.pressed]}>
          <IconTile icon={nudgeIcon(nudge)} />
          <View style={styles.text}>
            <View style={styles.top}>
              <Text
                variant={unread ? "bodyLargeEmphasized" : "bodyLarge"}
                numberOfLines={2}
                style={styles.title}
              >
                {title}
              </Text>
              <View style={styles.meta}>
                <UnreadDot unread={unread} />
                <Text variant="bodySmall" tone="secondary">
                  {time}
                </Text>
              </View>
            </View>
            {message ? (
              <Text variant="bodyMedium" tone="secondary" numberOfLines={4}>
                {message}
              </Text>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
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
  row: {
    paddingVertical: space[3],
    paddingHorizontal: layout.screenPadding,
  },
  content: { flexDirection: "row", alignItems: "flex-start", gap: space[3] },
  text: { flex: 1, gap: space[1] },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  title: { flex: 1 },
  pressed: { opacity: 0.6 },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    // Centres the time on the title's first line (22 high, the time 16).
    paddingTop: 3,
  },
  dot: { height: DOT, borderRadius: DOT / 2 },
});
