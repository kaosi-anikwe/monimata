// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Fab } from "../Fab.android";

// Compose's own views exist only on a device; the label and the screen
// reader's tap are ours.
jest.mock("@expo/ui/jetpack-compose", () => {
  const FloatingActionButton = Object.assign(() => null, { Icon: () => null });
  return {
    FloatingActionButton,
    Host: () => null,
    Icon: () => null,
  };
});

test("a screen reader's double tap reaches it", async () => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <Fab
        accessibilityLabel="Add transaction"
        onPress={onPress}
        testID="fab"
      />
    </ThemeProvider>,
  );
  await fireEvent(screen.getByLabelText("Add transaction"), "accessibilityTap");
  expect(onPress).toHaveBeenCalledTimes(1);
});
