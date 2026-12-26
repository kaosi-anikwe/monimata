// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { StatusBarFade } from "../StatusBarFade";

jest.unmock("react-native-safe-area-context");

test("reaches just past the status bar, and lets touches through", async () => {
  await render(
    <SafeAreaInsetsContext.Provider
      value={{ top: 50, bottom: 0, left: 0, right: 0 }}
    >
      <ThemeProvider>
        <StatusBarFade color="#FBFFF8" />
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  const fade = screen.getByTestId("status-bar-fade");
  expect(StyleSheet.flatten(fade.props.style)).toMatchObject({
    height: 60,
    experimental_backgroundImage:
      "linear-gradient(180deg, #FBFFF8, #FBFFF8CC, #FBFFF800)",
  });
  expect(fade.props.pointerEvents).toBe("none");
});
