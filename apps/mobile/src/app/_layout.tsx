// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
  usePathname,
  type Theme as NavigationTheme,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { LaunchCurtain, useOnboarding } from "@/features/onboarding";
import { useClearExports } from "@/features/plan";
import { AppLockCover, UpgradeCover } from "@/features/profile";
import {
  useOpenJoinedPlan,
  useOpenPendingInvite,
  usePendingInvite,
} from "@/features/together";
import { followWidgets } from "@/features/widgets";
import { DataProvider } from "@/lib/DataProvider";
import { useCurrentUser, useHasAccess, useSession } from "@/lib/auth/session";
// Applies the chosen light or dark mode before anything is drawn.
import "@/lib/preferences/appearance";
import { hideSplash, holdSplash, splashIsShowing } from "@/lib/splash";
import { ThemeProvider, useTheme } from "@/ui";

// The native splash stays until the first screen has drawn (lib/splash).
holdSplash();

// The website's links can open an article with the app closed. It goes over the
// app, or over onboarding when signed out, so there's somewhere to go back to.
export const unstable_settings = { anchor: "(app)" };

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
  const signedIn = status === "signedIn";
  // Deleting the account is open to anyone signed in, with a subscription or
  // without one, and says it's done after signing them out.
  const canDelete = useSession(
    (state) => state.status === "signedIn" || state.endedBecause === "deleted",
  );
  useEffect(() => followWidgets(), []);
  // The files plans were exported to don't stay on the phone.
  useClearExports();
  // The app needs a running trial or subscription and a plan; a
  // signed-in user without either is still in onboarding: the paywall, or
  // the questionnaire that makes the plan.
  const hasAccess = useHasAccess();
  // Onboarding holds the screen while a sign-in confirms (the tick, or the
  // existing-account sheet), then lets the app open.
  const holding = useOnboarding((state) => state.holding);
  const inApp =
    useSession(
      (state) => state.status === "signedIn" && state.planId !== null,
    ) &&
    hasAccess &&
    !holding;
  // An invite they said yes to before signing in comes next.
  useOpenPendingInvite(!holding);
  useOpenJoinedPlan(inApp);
  const { data: me } = useCurrentUser();
  const pathname = usePathname();
  // A cold start into the app plays the launch curtain over it.
  // Decided once, when the session is known; null until then.
  const [curtain, setCurtain] = useState<boolean | null>(null);
  if (curtain === null && status !== "restoring") {
    setCurtain(inApp && splashIsShowing());
  }
  // Arriving in the app from onboarding later (signing in, or
  // subscribing again) plays it with "Welcome back". Not from "Your plan is
  // ready", which is its own welcome.
  const [wasInApp, setWasInApp] = useState(inApp);
  const [greeting, setGreeting] = useState<string | null>(null);
  if (wasInApp !== inApp) {
    setWasInApp(inApp);
    if (
      inApp &&
      curtain === false &&
      useOnboarding.getState().step !== "ready"
    ) {
      const { joined } = usePendingInvite.getState();
      setGreeting(
        joined
          ? `You're in ${joined}`
          : me?.first_name
            ? `Welcome back, ${me.first_name}`
            : "Welcome back",
      );
    }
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
          <Stack.Protected
            guard={canDelete}
            redirectTo={{ name: "onboarding" }}
          >
            <Stack.Screen
              name="delete-account"
              options={{ animation: "default" }}
            />
          </Stack.Protected>
          {/* Who shares a plan: it can be handed over, or left, while locked. */}
          <Stack.Protected guard={signedIn} redirectTo={{ name: "onboarding" }}>
            <Stack.Screen name="together" options={{ animation: "default" }} />
          </Stack.Protected>
          {/* Invites open for anyone, signed in or not. */}
          <Stack.Screen name="join" options={{ animation: "default" }} />
          {/* The website's links to its articles open them here, for anyone. */}
          <Stack.Screen name="help/[slug]" options={{ animation: "default" }} />
          <Stack.Screen
            name="dev/ui-gallery"
            options={{ animation: "default" }}
          />
          <Stack.Screen name="dev/data" options={{ animation: "default" }} />
          <Stack.Screen name="dev/streak" options={{ animation: "default" }} />
        </Stack>
        {curtain && <LaunchCurtain onDone={() => setCurtain(false)} />}
        {greeting !== null && (
          <LaunchCurtain greeting={greeting} onDone={() => setGreeting(null)} />
        )}
        <AppLockCover />
        <UpgradeCover />
      </View>
    </NavigationThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
