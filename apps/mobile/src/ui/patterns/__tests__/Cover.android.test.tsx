// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";
import { BackHandler } from "react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Text } from "../../primitives/Text";
import { Cover } from "../Cover.android";

test("back leaves the app, and doesn't uncover it", async () => {
  const leave = jest.spyOn(BackHandler, "exitApp").mockImplementation(() => {});
  await render(
    <ThemeProvider>
      <Cover visible testID="cover">
        <Text>Locked</Text>
      </Cover>
    </ThemeProvider>,
  );
  await fireEvent(screen.getByTestId("cover"), "requestClose");
  expect(leave).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("cover")).toBeTruthy();
});
