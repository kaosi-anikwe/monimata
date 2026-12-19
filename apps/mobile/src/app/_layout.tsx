import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
  type Theme as NavigationTheme,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMemo } from "react";

import { DataProvider } from "@/lib/DataProvider";
import { ThemeProvider, useTheme } from "@/ui";

export default function RootLayout() {
  return (
    <DataProvider>
      <ThemeProvider>
        <RootStack />
      </ThemeProvider>
    </DataProvider>
  );
}

function RootStack() {
  const { scheme, colors } = useTheme();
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

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background.screen },
        }}
      />
    </NavigationThemeProvider>
  );
}
