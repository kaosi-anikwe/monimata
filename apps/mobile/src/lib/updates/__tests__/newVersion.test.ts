// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Where a newer version comes from, and which versions are newer. */
import { Platform } from "react-native";

import { appSource, isLater } from "../newVersion";

let mockChannel: string | null = null;
jest.mock("expo-updates", () => ({
  get channel() {
    return mockChannel;
  },
}));

afterEach(() => {
  mockChannel = null;
  jest.restoreAllMocks();
});

test.each([
  ["0.10.0", "0.9.1", true],
  ["1.0", "0.9.9", true],
  ["0.9.1", "0.9.0", true],
  ["0.9.0", "0.9.0", false],
  ["0.9", "0.9.0", false],
  ["0.8.9", "0.9.0", false],
])("%s after %s: %s", (version, than, later) => {
  expect(isLater(version, than)).toBe(later);
});

test("each phone has its own store", () => {
  jest.replaceProperty(Platform, "OS", "android");
  expect(appSource().url).toBe(
    "https://play.google.com/store/apps/details?id=ng.monimata",
  );
  jest.replaceProperty(Platform, "OS", "ios");
  expect(appSource().url).toBe("https://apps.apple.com/app/id6784310745");
});

test("a testers' copy goes back to GitHub, on any phone", () => {
  mockChannel = "github-release";
  expect(appSource()).toEqual({
    name: "GitHub",
    url: "https://github.com/kaosi-anikwe/monimata/releases",
  });
});
