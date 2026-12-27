// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The signed-in app. The root layout only shows it with a session. */
import { Stack } from "expo-router";

import { useNudgeNotifications } from "@/features/nudges";
import { useLockedPlan, usePlanGone } from "@/features/plan";
import { useSendWaiting } from "@/features/transactions";
import { useWidgetFigures } from "@/features/widgets";
import { useLiveUpdates } from "@/lib/live/useLiveUpdates";
import { useUploadPass } from "@/lib/sharing/uploadPass";

// A link to a screen (the app icon's menu) opens it over the tabs, so there's
// somewhere to go back to.
export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  // Registers the phone for pushes and opens the ones the user taps.
  useNudgeNotifications();
  // Bank alerts and changes made elsewhere show up without a refresh.
  useLiveUpdates();
  // The plan can be deleted on another phone, or its owner stop paying.
  usePlanGone();
  const locked = useLockedPlan();
  // Home-screen widgets show this month's plan, whichever month is open here.
  useWidgetFigures(!locked);
  // What was added without a connection goes once there is one.
  useSendWaiting();
  // Lets the phone send what's shared from other apps with this one closed.
  useUploadPass();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* A locked plan has nothing to show but why, on the page of plans. */}
      <Stack.Protected guard={!locked} redirectTo={{ name: "plans" }}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
    </Stack>
  );
}
