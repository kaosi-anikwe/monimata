// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Light, dark, or as the phone is set. */
import { Appearance } from "react-native";

import { deviceStorage } from "../../storage/storage";
import { setAppearance, useAppearance } from "../appearance";

const given = jest
  .spyOn(Appearance, "setColorScheme")
  .mockImplementation(() => {});

beforeEach(() => given.mockClear());

/** The choice the app starts with, and what it told the phone. */
function restart() {
  given.mockClear();
  let choice: string | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh start
    const fresh = require("../appearance") as typeof import("../appearance");
    choice = fresh.useAppearance.getState().choice;
  });
  return choice;
}

test("it follows the phone until the user picks", () => {
  expect(useAppearance.getState().choice).toBe("system");
  expect(restart()).toBe("system");
});

test("a choice applies at once, and is there on the next start", () => {
  setAppearance("dark");
  expect(given).toHaveBeenLastCalledWith("dark");
  expect(useAppearance.getState().choice).toBe("dark");
  expect(restart()).toBe("dark");

  setAppearance("system");
  expect(given).toHaveBeenLastCalledWith("auto");
  expect(restart()).toBe("system");
});

test("something unreadable counts as no choice", () => {
  deviceStorage().set("preferences.appearance", "sepia");
  expect(restart()).toBe("system");
});
