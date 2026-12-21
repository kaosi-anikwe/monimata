/** The signed-in app. The root layout only shows it with a session. */
import { Stack } from "expo-router";

import { useNudgeNotifications } from "@/features/nudges";

export default function AppLayout() {
  // Registers the phone for pushes and opens the ones the user taps.
  useNudgeNotifications();
  return <Stack screenOptions={{ headerShown: false }} />;
}
