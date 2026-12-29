// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";

import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Snackbar } from "../Snackbar";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function show(onHide: () => void, onPress = jest.fn()) {
  return render(
    <GestureHandlerRootView>
      <ThemeProvider>
        <Snackbar
          message="Assigned ₦20,000.00 to Rent"
          action={{ label: "Undo", onPress }}
          onHide={onHide}
          duration={1000}
        />
      </ThemeProvider>
    </GestureHandlerRootView>,
  );
}

test("shows the message, and its action hides it", async () => {
  const onHide = jest.fn();
  const onPress = jest.fn();
  await show(onHide, onPress);
  expect(screen.getByText("Assigned ₦20,000.00 to Rent")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onHide).toHaveBeenCalledTimes(1);
});

test("goes once its time is up", async () => {
  const onHide = jest.fn();
  await show(onHide);
  // The screen-reader check resolves first, then the timer starts.
  await Promise.resolve();
  await Promise.resolve();
  jest.advanceTimersByTime(1000);
  expect(onHide).toHaveBeenCalledTimes(1);
});

test("a screen reader gets time to hear it and reach its action", async () => {
  jest
    .mocked(AccessibilityInfo.isScreenReaderEnabled)
    .mockResolvedValueOnce(true);
  const onHide = jest.fn();
  await show(onHide);
  await Promise.resolve();
  await Promise.resolve();
  jest.advanceTimersByTime(19_000);
  expect(onHide).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1000);
  expect(onHide).toHaveBeenCalledTimes(1);
});

test("a tap on the message dismisses it early", async () => {
  const onHide = jest.fn();
  await render(
    <GestureHandlerRootView>
      <ThemeProvider>
        <Snackbar message="Moved ₦2,000.00" onHide={onHide} testID="bar" />
      </ThemeProvider>
    </GestureHandlerRootView>,
  );
  await fireEvent.press(screen.getByTestId("bar-message"));
  expect(onHide).toHaveBeenCalledTimes(1);
});
