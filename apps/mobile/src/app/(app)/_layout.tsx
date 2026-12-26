/** The signed-in app. The root layout only shows it with a session. */
import { Stack } from "expo-router";

import { useNudgeNotifications } from "@/features/nudges";
import { useClearExports, usePlanGone } from "@/features/plan";
import { useSendWaiting } from "@/features/transactions";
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
  // The plan can be deleted on another phone.
  usePlanGone();
  // The files plans were exported to don't stay on the phone.
  useClearExports();
  // What was added without a connection goes once there is one.
  useSendWaiting();
  // Lets the phone send what's shared from other apps with this one closed.
  useUploadPass();
  return <Stack screenOptions={{ headerShown: false }} />;
}
