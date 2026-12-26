// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react-native";

import { setAmountsHidden } from "@/lib/preferences/amounts";

import { useHideAmountsAction } from "../../patterns/useHideAmountsAction";
import { Amount } from "../Amount";
import { HideAmounts } from "../HideAmounts";

afterEach(() => act(() => setAmountsHidden(false)));

test("the eye hides amounts everywhere, and says when it's on", async () => {
  await render(
    <>
      <Amount amount={12_000_000} currency="NGN" />
      <HideAmounts />
      <HideAmounts />
    </>,
  );
  const [one] = screen.getAllByRole("switch", { name: "Hide amounts" });
  await fireEvent.press(one!);
  expect(screen.getByText("₦••••••")).toBeTruthy();
  // One setting, so every eye agrees.
  for (const eye of screen.getAllByRole("switch", { name: "Hide amounts" })) {
    expect(eye).toBeChecked();
  }
  await fireEvent.press(one!);
  expect(screen.getByText("₦12,000.00")).toBeTruthy();
});

test("in a header it says what a tap does", async () => {
  const { result } = await renderHook(() => useHideAmountsAction());
  expect(result.current).toMatchObject({
    icon: "eye",
    accessibilityLabel: "Hide amounts",
  });
  await act(() => {
    if ("onPress" in result.current) result.current.onPress();
  });
  expect(result.current).toMatchObject({
    icon: "eyeOff",
    accessibilityLabel: "Show amounts",
  });
});
