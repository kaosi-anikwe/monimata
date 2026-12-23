import type { Nudge, NudgeKind } from "@monimata/shared-types";
import { Settings01 } from "@untitledui/icons/Settings01";
import { WifiOff } from "@untitledui/icons/WifiOff";
import { useQueryClient } from "@tanstack/react-query";
import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";

import { errorMessage } from "@/lib/api/errors";
import { useOnline } from "@/lib/query/online";
import {
  EmptyState,
  Icon,
  IconButton,
  SegmentedPill,
  SwipeToDismiss,
  Text,
  layout,
  motion,
  selectionFeedback,
  space,
  textStyles,
  useTheme,
} from "@/ui";

import {
  refreshNudges,
  useDismissNudge,
  useMarkAllRead,
  useNudgeList,
  useOpenNudge,
  useUnreadCounts,
} from "../api/nudges";
import { NudgeRow } from "../components/NudgeRow";
import { NudgeSheet, useNudgeSheet } from "../components/NudgeSheet";
import { byDay, type ListItem } from "../day";
import { aboutOf, destinationOf, stacks } from "../destination";

const EMPTY: Record<NudgeKind, { title: string; body: string }> = {
  nudge: {
    title: "No nudges yet",
    body: "When your spending, budget or targets need you, MoniMata tells you here.",
  },
  update: {
    title: "No updates yet",
    body: "Bank alerts, statements and receipts show up here as they arrive.",
  },
};

/**
 * The Nudges page, from the bell on the Plan: Nudges (about your money) and
 * Updates (bank alerts, statements, receipts), each newest first under its
 * day. Tapping one marks it read and opens it: a Nudge in its sheet, an
 * update at what it's about. A full swipe takes it away. The gear opens Notifications settings.
 */
export function NudgesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ tab?: string }>();
  const asked: NudgeKind = params.tab === "update" ? "update" : "nudge";
  const [kind, setKind] = useState<NudgeKind>(asked);
  // A tapped push can open this page again on another tab.
  const [lastAsked, setLastAsked] = useState(asked);
  if (asked !== lastAsked) {
    setLastAsked(asked);
    setKind(asked);
  }
  const list = useNudgeList(kind);
  const unread = useUnreadCounts();
  const open = useOpenNudge();
  const sheet = useNudgeSheet();
  const dismiss = useDismissNudge();
  const markAllRead = useMarkAllRead();
  const online = useOnline();
  const [refreshing, setRefreshing] = useState(false);

  // Read again each time the page comes into view.
  useFocusEffect(
    useCallback(() => {
      void refreshNudges(queryClient);
    }, [queryClient]),
  );

  const nudges = useMemo(
    () => list.data?.pages.flatMap((page) => page.nudges) ?? [],
    [list.data],
  );
  const items = useMemo(() => byDay(nudges), [nudges]);
  const unreadHere =
    (kind === "nudge" ? unread.data?.nudges : unread.data?.updates) ??
    nudges.filter((n) => !n.is_opened).length;

  const count = (n: number | undefined) => (n ? ` (${n})` : "");
  const tabs = [
    { value: "nudge", label: `Nudges${count(unread.data?.nudges)}` },
    { value: "update", label: `Updates${count(unread.data?.updates)}` },
  ] as const;

  const press = (nudge: Nudge) => {
    if (nudge.kind === "nudge") {
      sheet.open(nudge);
      return;
    }
    open.mutate(nudge);
    const destination = destinationOf(nudge.context?.screen, aboutOf(nudge));
    if (!destination) return;
    if (stacks(destination)) router.push(destination);
    else router.dismissTo(destination);
  };

  const renderItem = ({ item }: { item: ListItem }) =>
    item.type === "day" ? (
      <Text
        variant="titleSmall"
        tone="secondary"
        accessibilityRole="header"
        style={styles.day}
      >
        {item.label}
      </Text>
    ) : (
      <SwipeToDismiss
        onDismiss={() => dismiss.mutate(item.nudge)}
        testID={`swipe-${item.nudge.id}`}
      >
        <NudgeRow nudge={item.nudge} onPress={() => press(item.nudge)} />
      </SwipeToDismiss>
    );

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Nudges",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background.screen },
          headerTintColor: colors.text.primary,
          headerTitleStyle: {
            fontFamily: textStyles.titleLarge.fontFamily,
            fontSize: textStyles.titleLarge.fontSize,
          },
          headerBackButtonDisplayMode: "minimal",
          headerRight: () => (
            <IconButton
              icon={Settings01}
              accessibilityLabel="Notification settings"
              onPress={() => router.push("/notification-settings")}
              testID="nudges-settings"
            />
          ),
        }}
      />
      <View style={styles.top}>
        <SegmentedPill
          options={tabs}
          value={kind}
          onChange={setKind}
          accessibilityLabel="Show"
          testID="nudges-tabs"
        />
        <View style={styles.actions}>
          {!online ? (
            <View style={styles.offline} accessible>
              <Icon icon={WifiOff} size="xs" tone="secondary" />
              <Text variant="bodyMedium" tone="secondary">
                Offline. These are the last you saw.
              </Text>
            </View>
          ) : (
            <View />
          )}
          {unreadHere > 0 ? (
            <Animated.View
              entering={FadeIn.duration(motion.duration.fast)}
              exiting={FadeOut.duration(motion.duration.fast)}
            >
              <Pressable
                accessibilityRole="button"
                hitSlop={space[3]}
                onPress={() => {
                  selectionFeedback();
                  markAllRead.mutate(kind);
                }}
                testID="mark-all-read"
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Text variant="labelLarge" tone="brand">
                  Mark all as read
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </View>

      {list.data ? (
        <Animated.FlatList
          key={kind}
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          // Rows below a dismissed one slide up into its place.
          itemLayoutAnimation={LinearTransition.duration(motion.duration.base)}
          contentContainerStyle={styles.list}
          contentInsetAdjustmentBehavior="automatic"
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) {
              void list.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <EmptyState {...EMPTY[kind]} framed={false} style={styles.empty} />
          }
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator
                accessibilityLabel="Loading more"
                color={colors.text.secondary}
                style={styles.more}
              />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.text.secondary}
              colors={[colors.accent.brand]}
              onRefresh={async () => {
                setRefreshing(true);
                await refreshNudges(queryClient);
                setRefreshing(false);
              }}
            />
          }
          testID="nudges-list"
        />
      ) : list.isError ? (
        <EmptyState
          title={
            kind === "nudge" ? "Nudges didn't load" : "Updates didn't load"
          }
          body={errorMessage(list.error)}
          action={{ label: "Try again", onPress: () => void list.refetch() }}
          framed={false}
          style={styles.empty}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading"
          color={colors.text.secondary}
          style={styles.more}
        />
      )}
      <NudgeSheet {...sheet.props} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    gap: space[3],
  },
  actions: {
    minHeight: space[6],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
  },
  offline: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  pressed: { opacity: 0.6 },
  // Rows run edge to edge, so a swipe's red fills the width; each row pads
  // its own content.
  list: { paddingBottom: space[12] },
  day: {
    paddingTop: space[4],
    paddingBottom: space[1],
    paddingHorizontal: layout.screenPadding,
  },
  empty: { marginTop: space[12], marginHorizontal: layout.screenPadding },
  more: { marginVertical: space[6] },
});
