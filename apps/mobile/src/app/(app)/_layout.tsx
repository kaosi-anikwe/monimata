/** The signed-in app. The root layout only shows it with a session. */
import { Stack } from "expo-router";

import { useNudgeNotifications } from "@/features/nudges";
import { useSendWaiting } from "@/features/transactions";
import { useLiveUpdates } from "@/lib/live/useLiveUpdates";

export default function AppLayout() {
  // Registers the phone for pushes and opens the ones the user taps.
  useNudgeNotifications();
  // Bank alerts and changes made elsewhere show up without a refresh.
  useLiveUpdates();
  // What was added without a connection goes once there is one.
  useSendWaiting();
  return <Stack screenOptions={{ headerShown: false }} />;
}
