/** The Streak and its celebrations (development builds only). */
import { Redirect } from "expo-router";

import { StreakScreen } from "@/features/streak/screens/StreakScreen";

export default function StreakRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <StreakScreen />;
}
