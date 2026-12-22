import { DotsGrid } from "@untitledui/icons/DotsGrid";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { impactFeedback, selectionFeedback } from "../internal/feedback";
import { easing } from "../internal/motion";
import { Emoji } from "../primitives/Emoji";
import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, motion, radius, sizes, space } from "../tokens";
import type {
  ReorderItem,
  ReorderListProps,
  ReorderSection,
} from "./ReorderList.types";

/** Rows settle into place with this spring, without bouncing past it. */
const SETTLE = { damping: 28, stiffness: 320, mass: 0.8 } as const;

/**
 * Rows to put in order, on Android: Compose has no reorderable list, so this
 * is our own (Q115). Press and hold a row, then drag it; the others make
 * room. Screen readers get Move up and Move down. Rows move within their
 * section, as on iOS.
 */
export function ReorderList({ sections, onMove, testID }: ReorderListProps) {
  const [dragging, setDragging] = useState(false);
  return (
    <ScrollView
      scrollEnabled={!dragging}
      contentContainerStyle={styles.content}
      testID={testID}
    >
      {sections.map((section) => (
        <SectionList
          key={section.id}
          section={section}
          onMove={(from, to) => onMove(section.id, from, to)}
          onDragging={setDragging}
        />
      ))}
    </ScrollView>
  );
}

function SectionList({
  section,
  onMove,
  onDragging,
}: {
  section: ReorderSection;
  onMove: (from: number, to: number) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const { colors } = useTheme();
  const ids = section.items.map((item) => item.id);
  // Where each row sits now, by id, as the drag reorders them.
  const slots = useSharedValue<Record<string, number>>(slotsOf(ids));
  const [rowHeight, setRowHeight] = useState<number>(sizes.row);
  const height = useSharedValue<number>(sizes.row);
  const key = ids.join(",");
  useEffect(() => {
    slots.set(slotsOf(key ? key.split(",") : []));
  }, [key, slots]);

  return (
    <View style={styles.section}>
      {section.title ? (
        <Text variant="titleMedium">{section.title}</Text>
      ) : null}
      <View
        style={[
          styles.card,
          {
            height: rowHeight * section.items.length,
            backgroundColor: colors.background.card,
            borderColor: colors.border.default,
          },
        ]}
      >
        {section.items.map((item, index) => (
          <Row
            key={item.id}
            item={item}
            index={index}
            count={section.items.length}
            slots={slots}
            height={height}
            onMeasure={(h) => {
              if (h > height.get()) {
                height.set(h);
                setRowHeight(h);
              }
            }}
            onMove={onMove}
            onDragging={onDragging}
          />
        ))}
      </View>
    </View>
  );
}

function slotsOf(ids: readonly string[]): Record<string, number> {
  return Object.fromEntries(ids.map((id, i) => [id, i]));
}

function Row({
  item,
  index,
  count,
  slots,
  height,
  onMeasure,
  onMove,
  onDragging,
}: {
  item: ReorderItem;
  index: number;
  count: number;
  slots: SharedValue<Record<string, number>>;
  height: SharedValue<number>;
  onMeasure: (height: number) => void;
  onMove: (from: number, to: number) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const { colors } = useTheme();
  const active = useSharedValue(false);
  const top = useSharedValue(index * sizes.row);
  const start = useSharedValue(0);

  const pickUp = () => {
    impactFeedback();
    onDragging(true);
  };
  const drop = (to: number) => {
    onDragging(false);
    if (to !== index) {
      impactFeedback();
      onMove(index, to);
    }
  };

  const pan = usePanGesture({
    activateAfterLongPress: 250,
    onActivate: () => {
      "worklet";
      active.set(true);
      start.set(slots.get()[item.id]! * height.get());
      scheduleOnRN(pickUp);
    },
    onUpdate: (event) => {
      "worklet";
      const h = height.get();
      const y = Math.min(
        Math.max(0, start.get() + event.translationY),
        (count - 1) * h,
      );
      top.set(y);
      const to = Math.round(y / h);
      const map = slots.get();
      const from = map[item.id]!;
      if (to === from) return;
      // The row now at `to` takes the dragged row's old place.
      const next: Record<string, number> = {};
      for (const id of Object.keys(map)) {
        const slot = map[id]!;
        next[id] =
          id === item.id
            ? to
            : from < to && slot > from && slot <= to
              ? slot - 1
              : from > to && slot < from && slot >= to
                ? slot + 1
                : slot;
      }
      slots.set(next);
      scheduleOnRN(selectionFeedback);
    },
    onFinalize: () => {
      "worklet";
      if (!active.get()) return;
      active.set(false);
      const to = slots.get()[item.id]!;
      top.set(
        withTiming(
          to * height.get(),
          { duration: motion.duration.fast, easing: easing.out },
          () => scheduleOnRN(drop, to),
        ),
      );
    },
  });

  const style = useAnimatedStyle(() => {
    const target = slots.get()[item.id]! * height.get();
    return {
      top: active.get() ? top.get() : withSpring(target, SETTLE),
      zIndex: active.get() ? 1 : 0,
      transform: [{ scale: withTiming(active.get() ? 1.02 : 1) }],
      boxShadow: active.get() ? "0 6px 16px rgba(0,0,0,0.16)" : "none",
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible
        accessibilityLabel={item.label}
        accessibilityHint="Press and hold, then drag, to move it"
        accessibilityActions={[
          ...(index > 0 ? [{ name: "up", label: "Move up" }] : []),
          ...(index < count - 1 ? [{ name: "down", label: "Move down" }] : []),
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "up") onMove(index, index - 1);
          if (e.nativeEvent.actionName === "down") onMove(index, index + 1);
        }}
        onLayout={(e) => onMeasure(e.nativeEvent.layout.height)}
        style={[
          styles.row,
          { backgroundColor: colors.background.card },
          index > 0 && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border.default,
          },
          style,
        ]}
        testID={`reorder-${item.id}`}
      >
        {item.emoji ? <Emoji emoji={item.emoji} box={sizes.icon.xl} /> : null}
        <Text variant="bodyLarge" style={styles.label}>
          {item.label}
        </Text>
        <Icon icon={DotsGrid} size="md" tone="secondary" />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  section: { gap: space[2] },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  row: {
    position: "absolute",
    left: 0,
    right: 0,
    minHeight: sizes.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  label: { flex: 1 },
});
