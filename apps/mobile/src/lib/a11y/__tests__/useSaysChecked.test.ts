// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, renderHook } from "@testing-library/react-native";
import { AccessibilityInfo, Platform } from "react-native";

import { useSaysChecked } from "../useSaysChecked";

const said = jest.spyOn(AccessibilityInfo, "announceForAccessibility");

beforeEach(() => said.mockReset());
afterEach(() => jest.restoreAllMocks());

function onPlatform(os: "android" | "ios") {
  jest.replaceProperty(Platform, "OS", os);
  return renderHook(
    ({ checked }: { checked: boolean }) => useSaysChecked(checked),
    { initialProps: { checked: false } },
  );
}

test("on Android a press that ticks or unticks says so", async () => {
  const { result, rerender } = await onPlatform("android");
  await act(async () => result.current());
  await rerender({ checked: true });
  expect(said).toHaveBeenLastCalledWith("Checked");
  await act(async () => result.current());
  await rerender({ checked: false });
  expect(said).toHaveBeenLastCalledWith("Not checked");
});

test("a change nobody pressed for says nothing", async () => {
  const { rerender } = await onPlatform("android");
  await rerender({ checked: true });
  expect(said).not.toHaveBeenCalled();
});

test("VoiceOver says it by itself", async () => {
  const { result, rerender } = await onPlatform("ios");
  await act(async () => result.current());
  await rerender({ checked: true });
  expect(said).not.toHaveBeenCalled();
});
