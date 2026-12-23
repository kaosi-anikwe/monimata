/** The signed-in app. The root layout only shows it with a session. */
import { Stack } from "expo-router";

import { useNudgeNotifications } from "@/features/nudges";
import { useLiveUpdates } from "@/lib/live/useLiveUpdates";

export default function AppLayout() {
  // Registers the phone for pushes and opens the ones the user taps.
  useNudgeNotifications();
  // Bank alerts and changes made elsewhere show up without a refresh.
  useLiveUpdates();
  return <Stack screenOptions={{ headerShown: false }} />;
}
