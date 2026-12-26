// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { NudgeSettings } from "@monimata/shared-types";
import { BellOff01 } from "@untitledui/icons/BellOff01";
import { Stack } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { errorMessage } from "@/lib/api/errors";
import { askForPush, usePushPermission } from "@/lib/notifications/push";
import {
  Button,
  Card,
  ChoiceMenu,
  EmptyState,
  Icon,
  ListGroup,
  SettingRow,
  Switch,
  Text,
  TimeField,
  layout,
  motion,
  space,
  textStyles,
  useTheme,
} from "@/ui";

import { useNudgeSettings, useUpdateNudgeSettings } from "../api/nudges";

const LIMITS = ["1", "2", "3", "5", "10"] as const;
const VOICES = [
  { value: "pidgin", label: "Pidgin" },
  { value: "formal", label: "English" },
] as const;

/**
 * Notifications settings, from the gear on the Nudges page (and, later, from
 * Settings): which pushes come, quiet hours, a daily limit, and the voice
 * nudges speak in. Each change saves at once. When the phone has
 * notifications off for MoniMata, the top says so and leads to the switch.
 */
export function NotificationSettingsScreen() {
  const { colors } = useTheme();
  const settings = useNudgeSettings();
  const update = useUpdateNudgeSettings();

  const save = (change: Partial<NudgeSettings>) => update.mutate(change);
  const s = settings.data;

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Notifications",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background.screen },
          headerTintColor: colors.text.primary,
          headerTitleStyle: {
            fontFamily: textStyles.titleLarge.fontFamily,
            fontSize: textStyles.titleLarge.fontSize,
          },
          headerBackButtonDisplayMode: "minimal",
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="notification-settings"
      >
        <PhonePermission />
        {s ? (
          <>
            <ListGroup title="Push notifications">
              <SettingRow
                title="Nudges"
                description="When your spending, budget or targets need you."
                control={
                  <Switch
                    value={s.enabled}
                    onValueChange={(enabled) => save({ enabled })}
                    accessibilityLabel="Nudges"
                    testID="setting-nudges"
                  />
                }
              />
              <SettingRow
                title="Transactions"
                description="Each one your bank tells us about, and where it was filed. In a plan you share, everyone hears of it until someone deals with it."
                control={
                  <Switch
                    value={s.transactions_push}
                    onValueChange={(transactions_push) =>
                      save({ transactions_push })
                    }
                    accessibilityLabel="Transactions"
                    testID="setting-transactions"
                  />
                }
              />
              <SettingRow
                title="Updates"
                description="Statements, receipts and bank alerts that need you. They're listed on the Nudges page either way."
                control={
                  <Switch
                    value={s.updates_push}
                    onValueChange={(updates_push) => save({ updates_push })}
                    accessibilityLabel="Updates"
                    testID="setting-updates"
                  />
                }
              />
            </ListGroup>

            <ListGroup title="Quiet hours">
              <SettingRow
                title="From"
                control={
                  <TimeField
                    value={s.quiet_hours_start}
                    onChange={(quiet_hours_start) =>
                      save({ quiet_hours_start })
                    }
                    accessibilityLabel="Quiet hours start"
                    testID="setting-quiet-start"
                  />
                }
              />
              <SettingRow
                title="Until"
                control={
                  <TimeField
                    value={s.quiet_hours_end}
                    onChange={(quiet_hours_end) => save({ quiet_hours_end })}
                    accessibilityLabel="Quiet hours end"
                    testID="setting-quiet-end"
                  />
                }
              />
            </ListGroup>
            <Text variant="bodyMedium" tone="secondary" style={styles.note}>
              {s.quiet_hours_start === s.quiet_hours_end
                ? "Pushes can come at any hour. Set two different times for a quiet stretch."
                : "Nothing pushes in these hours, on your phone's clock. What comes in waits until they end."}
            </Text>

            <ListGroup title="Nudges">
              <SettingRow
                title="Daily limit"
                description="How many nudges can reach your phone in a day. The rest wait on the Nudges page. Transactions and updates don't count."
                inactive={!s.enabled}
                control={
                  <ChoiceMenu
                    value={String(s.fatigue_limit)}
                    options={limitOptions(s.fatigue_limit)}
                    onChange={(value) => save({ fatigue_limit: Number(value) })}
                    accessibilityLabel="Daily limit"
                    testID="setting-limit"
                  />
                }
              />
              <SettingRow
                title="Voice"
                description="How MoniMata talks to you."
                control={
                  <ChoiceMenu
                    value={s.language}
                    options={VOICES}
                    onChange={(language) => save({ language })}
                    accessibilityLabel="Voice"
                    testID="setting-voice"
                  />
                }
              />
            </ListGroup>
            {update.isError ? (
              <Animated.View
                entering={FadeIn.duration(motion.duration.fast)}
                exiting={FadeOut.duration(motion.duration.fast)}
              >
                <Text
                  variant="bodyMedium"
                  tone="danger"
                  accessibilityRole="alert"
                >
                  {`That change didn't save. ${errorMessage(update.error)}`}
                </Text>
              </Animated.View>
            ) : null}
          </>
        ) : settings.isError ? (
          <EmptyState
            title="Your settings didn't load"
            body={errorMessage(settings.error)}
            action={{
              label: "Try again",
              onPress: () => void settings.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading your settings"
            color={colors.text.secondary}
            style={styles.loading}
          />
        )}
      </ScrollView>
    </>
  );
}

function limitOptions(current: number) {
  const values: string[] = [...LIMITS];
  if (!values.includes(String(current))) values.push(String(current));
  return values
    .sort((a, b) => Number(a) - Number(b))
    .map((value) => ({
      value,
      label: `${value} a day`,
    }));
}

/**
 * The phone's own permission, which outranks the switches below: when it's
 * off, say so and lead to where it's turned on.
 */
function PhonePermission() {
  const { permission, refresh } = usePushPermission();
  const [asking, setAsking] = useState(false);
  if (!permission || permission.status === "granted") return null;
  // Undecided, or Android after one "Don't allow": the phone can still ask.
  const canAsk = permission.canAskAgain;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
    >
      <Card style={styles.permission} testID="push-permission">
        <View style={styles.permissionText}>
          <Icon icon={BellOff01} size="md" tone="secondary" />
          <Text variant="bodyMedium" style={styles.flex}>
            {canAsk
              ? "Notifications are off. Turn them on to hear when your money needs you."
              : "Notifications for MoniMata are off in your phone's settings."}
          </Text>
        </View>
        <Button
          size="sm"
          label={canAsk ? "Turn on notifications" : "Open phone settings"}
          loading={asking}
          onPress={async () => {
            if (!canAsk) {
              void Linking.openSettings();
              return;
            }
            setAsking(true);
            await askForPush().catch(() => false);
            setAsking(false);
            await refresh();
          }}
          style={styles.selfStart}
          testID="push-permission-action"
        />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  note: { marginTop: -space[4] },
  loading: { marginTop: space[10] },
  permission: { gap: space[3] },
  permissionText: { flexDirection: "row", gap: space[3] },
  flex: { flex: 1 },
  selfStart: { alignSelf: "flex-start" },
});
