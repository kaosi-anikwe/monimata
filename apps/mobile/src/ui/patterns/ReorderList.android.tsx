// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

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
import {
  LEADING,
  LIST_GAP,
  ListPositionContext,
} from "../internal/ListContainer";
import { easing } from "../internal/motion";
import { Icon } from "../primitives/Icon";
import { IconTile } from "../primitives/IconTile";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, motion, radius, space } from "../tokens";
import type {
  ReorderItem,
  ReorderListProps,
  ReorderSection,
} from "./ReorderList.types";

/** Rows settle into place with this spring, without bouncing past it. */
const SETTLE = { damping: 28, stiffness: 320, mass: 0.8 } as const;
const SHAPE = { duration: motion.duration.fast } as const;
/** A row's height until it's measured: at large text it's taller. */
const ROW = LEADING + 2 * space[2.5];

/**
 * Rows to put in order, on Android: Compose has no reorderable list, so this
 * is our own, in the look of a ListGroup. Press and hold a row, then drag it;
 * the others make room. Screen readers get Move up and Move down. Rows move within their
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
  const ids = section.items.map((item) => item.id);
  // Where each row sits now, by id, as the drag reorders them.
  const slots = useSharedValue<Record<string, number>>(slotsOf(ids));
  // From one row's top to the next one's.
  const [rowPitch, setRowPitch] = useState(ROW + LIST_GAP);
  const pitch = useSharedValue(ROW + LIST_GAP);
  const key = ids.join(",");
  useEffect(() => {
    slots.set(slotsOf(key ? key.split(",") : []));
  }, [key, slots]);

  return (
    <View style={styles.section}>
      {section.title ? (
        <Text variant="titleMedium">{section.title}</Text>
      ) : null}
      <View style={{ height: rowPitch * section.items.length - LIST_GAP }}>
        {section.items.map((item, index) => (
          <Row
            key={item.id}
            item={item}
            index={index}
            count={section.items.length}
            slots={slots}
            pitch={pitch}
            onMeasure={(height) => {
              if (height + LIST_GAP > pitch.get()) {
                pitch.set(height + LIST_GAP);
                setRowPitch(height + LIST_GAP);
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
  pitch,
  onMeasure,
  onMove,
  onDragging,
}: {
  item: ReorderItem;
  index: number;
  count: number;
  slots: SharedValue<Record<string, number>>;
  pitch: SharedValue<number>;
  onMeasure: (height: number) => void;
  onMove: (from: number, to: number) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const { colors } = useTheme();
  const active = useSharedValue(false);
  const top = useSharedValue(index * (ROW + LIST_GAP));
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
      start.set(slots.get()[item.id]! * pitch.get());
      scheduleOnRN(pickUp);
    },
    onUpdate: (event) => {
      "worklet";
      const h = pitch.get();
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
          to * pitch.get(),
          { duration: motion.duration.fast, easing: easing.out },
          () => scheduleOnRN(drop, to),
        ),
      );
    },
  });

  const style = useAnimatedStyle(() => {
    const slot = slots.get()[item.id]!;
    const target = slot * pitch.get();
    // Wide at the group's ends, and all round while it's held.
    const above = active.get() || slot === 0 ? radius.lg : radius.xs;
    const below = active.get() || slot === count - 1 ? radius.lg : radius.xs;
    return {
      borderTopLeftRadius: withTiming(above, SHAPE),
      borderTopRightRadius: withTiming(above, SHAPE),
      borderBottomLeftRadius: withTiming(below, SHAPE),
      borderBottomRightRadius: withTiming(below, SHAPE),
      top: active.get() ? top.get() : withSpring(target, SETTLE),
      zIndex: active.get() ? 1 : 0,
      transform: [{ scale: withTiming(active.get() ? 1.02 : 1) }],
      // An empty shadow, since "none" leaves the last one drawn on Android.
      boxShadow: active.get()
        ? "0 6px 16px rgba(0,0,0,0.16)"
        : "0 0 0 rgba(0,0,0,0)",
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
          { backgroundColor: colors.background.container },
          style,
        ]}
        testID={`reorder-${item.id}`}
      >
        {item.emoji ? (
          <ListPositionContext.Provider value="only">
            <IconTile icon={item.emoji} />
          </ListPositionContext.Provider>
        ) : null}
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
  row: {
    position: "absolute",
    left: 0,
    right: 0,
    minHeight: ROW,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[2.5],
  },
  label: { flex: 1 },
});
