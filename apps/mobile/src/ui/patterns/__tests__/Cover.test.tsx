// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Text } from "../../primitives/Text";
import { Cover } from "../Cover";

const show = (visible: boolean) => (
  <ThemeProvider>
    <Text>₦12,000</Text>
    <Cover visible={visible} testID="cover">
      <Text>Locked</Text>
    </Cover>
  </ThemeProvider>
);

test("covers the app only while it's visible, and keeps what's under it", async () => {
  await render(show(true));
  expect(screen.getByTestId("cover")).toBeTruthy();
  expect(screen.getByText("Locked")).toBeTruthy();
  await screen.rerender(show(false));
  expect(screen.queryByTestId("cover")).toBeNull();
  expect(screen.getByText("₦12,000")).toBeTruthy();
});
