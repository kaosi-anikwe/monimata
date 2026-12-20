import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
  usePathname,
  type Theme as NavigationTheme,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { LaunchCurtain } from "@/features/onboarding";
import { DataProvider } from "@/lib/DataProvider";
import { useSession } from "@/lib/auth/session";
import { hideSplash, holdSplash, splashIsShowing } from "@/lib/splash";
import { ThemeProvider, useTheme } from "@/ui";

// The native splash stays until the first screen has drawn (lib/splash).
holdSplash();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <DataProvider>
        <ThemeProvider>
          <RootStack />
        </ThemeProvider>
      </DataProvider>
    </GestureHandlerRootView>
  );
}

function RootStack() {
  const { scheme, colors } = useTheme();
  const status = useSession((state) => state.status);
  // The app needs a plan; a signed-in user without one is still in
  // onboarding, which makes it.
  const inApp = useSession(
    (state) => state.status === "signedIn" && state.planId !== null,
  );
  const pathname = usePathname();
  // A cold start into the app plays the launch curtain over it (Q56).
  // Decided once, when the session is known; null until then.
  const [curtain, setCurtain] = useState<boolean | null>(null);
  if (curtain === null && status !== "restoring") {
    setCurtain(inApp && splashIsShowing());
  }

  // Native headers and screen backgrounds read the navigation theme.
  const navigationTheme = useMemo<NavigationTheme>(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        primary: colors.text.brand,
        background: colors.background.screen,
        card: colors.background.screen,
        text: colors.text.primary,
        border: colors.border.default,
        notification: colors.status.dangerFill,
      },
    };
  }, [scheme, colors]);

  // Restoring reads the phone's own storage: the splash covers it.
  if (status === "restoring") return null;

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <View
        style={styles.root}
        onLayout={() => {
          // Onboarding and the curtain hide the splash themselves, in step
          // with their first animation; any other first screen (a dev route
          // opened by link) just needs it gone.
          if (!curtain && pathname !== "/onboarding") hideSplash();
        }}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            animation: "fade",
            contentStyle: { backgroundColor: colors.background.screen },
          }}
        >
          <Stack.Protected guard={inApp} redirectTo={{ name: "onboarding" }}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={!inApp} redirectTo={{ name: "(app)" }}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
          <Stack.Screen
            name="dev/ui-gallery"
            options={{ animation: "default" }}
          />
          <Stack.Screen name="dev/data" options={{ animation: "default" }} />
        </Stack>
        {curtain && <LaunchCurtain onDone={() => setCurtain(false)} />}
      </View>
    </NavigationThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
