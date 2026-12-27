// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Bell01 } from "@untitledui/icons/Bell01";
import { Grid01 } from "@untitledui/icons/Grid01";
import { Download01 } from "@untitledui/icons/Download01";
import { CreditCard02 } from "@untitledui/icons/CreditCard02";
import { Fingerprint01 } from "@untitledui/icons/Fingerprint01";
import { HelpCircle } from "@untitledui/icons/HelpCircle";
import { Hourglass01 } from "@untitledui/icons/Hourglass01";
import { InfoCircle } from "@untitledui/icons/InfoCircle";
import { LogOut01 } from "@untitledui/icons/LogOut01";
import { Moon01 } from "@untitledui/icons/Moon01";
import { Stars02 } from "@untitledui/icons/Stars02";
import { Trash01 } from "@untitledui/icons/Trash01";
import { User01 } from "@untitledui/icons/User01";
import { Wallet02 } from "@untitledui/icons/Wallet02";
import { Stack, useRouter } from "expo-router";
import { useState, type ComponentProps } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { days } from "@/features/reflect/age";
import { useAgeOfMoney } from "@/features/reflect/api/reports";
import { StreakSheet, useStreak, useStreakToday } from "@/features/streak";
import { Flame } from "@/features/streak/components/Flame";
import { SignOutSheet } from "@/features/transactions/components/SignOutSheet";
import { fullName } from "@/lib/auth/names";
import { useCurrentUser } from "@/lib/auth/session";
import { setAppLock, useAppLock } from "@/lib/lock/appLock";
import { useCurrentPlan } from "@/lib/plan/currentPlan";
import {
  setAppearance,
  useAppearance,
  type AppearanceChoice,
} from "@/lib/preferences/appearance";
import {
  appSource,
  getNewVersion,
  useNewVersion,
} from "@/lib/updates/newVersion";
import {
  Avatar,
  ChoiceMenu,
  Icon,
  ListGroup,
  ListRow,
  SettingRow,
  Switch,
  Text,
  layout,
  sizes,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

const APPEARANCES: readonly { value: AppearanceChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const icon = (of: ComponentProps<typeof Icon>["icon"]) => (
  <Icon icon={of} size="md" tone="secondary" />
);

/**
 * Profile, from the avatar on the Plan (Figma 183:48675 and 183:46194, in one
 * page): who's signed in, how they're doing, and every setting that isn't the
 * Plan's own.
 */
export function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: me } = useCurrentUser();
  const name = fullName(me);
  const [leaving, setLeaving] = useState(false);
  const newVersion = useNewVersion();

  return (
    <>
      <Stack.Screen options={stackHeader(colors, "Profile")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="profile"
      >
        <View style={styles.head}>
          <Avatar name={name || "You"} size="xl" />
          <View style={styles.who}>
            {name ? (
              <Text
                variant="titleLarge"
                accessibilityRole="header"
                style={styles.center}
              >
                {name}
              </Text>
            ) : null}
            <Text tone="secondary" style={styles.center}>
              {me?.email}
            </Text>
          </View>
        </View>

        <Progress />

        <ListGroup title="App">
          {newVersion ? (
            <ListRow
              title="Update MoniMata"
              subtitle={`A new version is on ${appSource().name}`}
              leading={icon(Download01)}
              accessory="external"
              onPress={getNewVersion}
              testID="profile-new-version"
            />
          ) : null}
          <ListRow
            title="Notifications"
            leading={icon(Bell01)}
            accessory="chevron"
            onPress={() => router.push("/notification-settings")}
            testID="profile-notifications"
          />
          <ListRow
            title="AI predictions"
            leading={icon(Stars02)}
            accessory="chevron"
            onPress={() => router.push("/ai-settings")}
            testID="profile-ai"
          />
          <AppearanceRow />
          <AppLockRow />
          <ListRow
            title="Widgets"
            leading={icon(Grid01)}
            accessory="chevron"
            onPress={() => router.push("/widgets")}
            testID="profile-widgets"
          />
          <ListRow
            title="Help"
            leading={icon(HelpCircle)}
            accessory="chevron"
            onPress={() => router.push("/help")}
            testID="profile-help"
          />
          <ListRow
            title="About MoniMata"
            leading={icon(InfoCircle)}
            accessory="chevron"
            onPress={() => router.push("/about")}
            testID="profile-about"
          />
        </ListGroup>

        <ListGroup title="Account">
          <ListRow
            title="Personal details"
            leading={icon(User01)}
            accessory="chevron"
            onPress={() => router.push("/personal-details")}
            testID="profile-details"
          />
          <ListRow
            title="Subscription"
            leading={icon(CreditCard02)}
            accessory="chevron"
            onPress={() => router.push("/subscription")}
            testID="profile-subscription"
          />
          <ListRow
            title="Sign out"
            leading={icon(LogOut01)}
            onPress={() => setLeaving(true)}
            testID="profile-sign-out"
          />
          <ListRow
            title="Delete account"
            leading={icon(Trash01)}
            accessory="chevron"
            onPress={() => router.push("/delete-account")}
            testID="profile-delete-account"
          />
        </ListGroup>
      </ScrollView>
      <SignOutSheet isPresented={leaving} onDismiss={() => setLeaving(false)} />
    </>
  );
}

/**
 * The plan that's open, which leads to the others, then the Streak and the age
 * of money, each leading to what's behind it.
 */
function Progress() {
  const router = useRouter();
  const { data: plan } = useCurrentPlan();
  const { data: streak } = useStreak();
  const today = useStreakToday();
  // The range Age of money opens with, so the page behind this has its answer.
  const { data: ages } = useAgeOfMoney("6");
  const age = ages?.months.at(-1)?.days ?? null;
  const [streakOpen, setStreakOpen] = useState(false);
  const streakText = streak
    ? streak.days > 0
      ? days(streak.days)
      : "Not started"
    : "";
  const ageText = ages ? (age === null ? "Not known yet" : days(age)) : "";
  return (
    <>
      <ListGroup>
        <ListRow
          title="Plan"
          subtitle={plan?.name ?? " "}
          leading={icon(Wallet02)}
          accessory="chevron"
          onPress={() => router.push("/plans")}
          testID="profile-plan"
        />
        <ListRow
          title="Streak"
          leading={<Flame size={sizes.icon.md} lit={today?.lit ?? false} />}
          trailing={<Text tone="secondary">{streakText}</Text>}
          accessory="chevron"
          accessibilityLabel={`Streak, ${streakText}`}
          onPress={streak ? () => setStreakOpen(true) : undefined}
          testID="profile-streak"
        />
        <ListRow
          title="Age of money"
          leading={icon(Hourglass01)}
          trailing={<Text tone="secondary">{ageText}</Text>}
          accessory="chevron"
          accessibilityLabel={`Age of money, ${ageText}`}
          onPress={() => router.push("/age-of-money")}
          testID="profile-age"
        />
      </ListGroup>
      {streak ? (
        <StreakSheet
          streak={streak}
          isPresented={streakOpen}
          onDismiss={() => setStreakOpen(false)}
        />
      ) : null}
    </>
  );
}

function AppearanceRow() {
  const choice = useAppearance((state) => state.choice);
  return (
    <SettingRow
      title="Appearance"
      leading={icon(Moon01)}
      control={
        <ChoiceMenu
          value={choice}
          options={APPEARANCES}
          onChange={setAppearance}
          accessibilityLabel="Appearance"
          testID="profile-appearance"
        />
      }
    />
  );
}

function AppLockRow() {
  const enabled = useAppLock((state) => state.enabled);
  const [unprotected, setUnprotected] = useState(false);
  const change = async (next: boolean) => {
    setUnprotected((await setAppLock(next)) === "noScreenLock");
  };
  return (
    <SettingRow
      title="App lock"
      description={
        unprotected
          ? "Set a screen lock in your phone's settings first."
          : "Open MoniMata with your fingerprint, face or phone PIN."
      }
      leading={icon(Fingerprint01)}
      control={
        <Switch
          value={enabled}
          onValueChange={(next) => void change(next)}
          accessibilityLabel="App lock"
          testID="profile-app-lock"
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[4],
    paddingBottom: space[10],
    gap: space[6],
  },
  head: { alignItems: "center", gap: space[3] },
  who: { gap: space[1] },
  center: { textAlign: "center" },
});
