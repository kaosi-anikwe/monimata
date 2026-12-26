// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { colorSchemes } from "../../tokens";
import { headerActions } from "../headerActions.android";

const colors = colorSchemes.light;

test("Android: icon buttons and a menu in the top bar", async () => {
  const onPress = jest.fn();
  const onSelect = jest.fn();
  const { headerRight } = headerActions(colors, [
    { icon: "edit", accessibilityLabel: "Edit", onPress, testID: "edit" },
    {
      accessibilityLabel: "Options",
      sections: [{ items: [{ id: "delete", title: "Delete" }] }],
      onSelect,
      testID: "menu",
    },
  ]);
  await render(<ThemeProvider>{headerRight?.()}</ThemeProvider>);
  await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
  expect(onPress).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Options" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("menuitem", { name: "Delete" }));
  expect(onSelect).toHaveBeenCalledWith("delete");
});

test("Android: no buttons, no space for them", () => {
  expect(headerActions(colors, []).headerRight).toBeUndefined();
});
