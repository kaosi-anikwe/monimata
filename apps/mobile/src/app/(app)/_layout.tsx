/** The signed-in app. The root layout only shows it with a session. */
import { Stack } from "expo-router";

export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
