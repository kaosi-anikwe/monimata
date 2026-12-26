// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Text } from "../../primitives/Text";
import { PRESS_DELAY } from "../../internal/feedback";
import { listItemShape, positionOf } from "../../internal/ListContainer";
import { ListItem } from "../ListItem";

const height = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight;

test("a row is Material's height for its lines, and reads as one", async () => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <ListItem
        icon="🏠"
        position="only"
        title="Rent"
        accessibilityLabel="Rent"
        testID="one"
      />
      <ListItem
        icon="🏠"
        position="only"
        title="Rent"
        supporting="Zenith"
        trailing={<Text>−₦100</Text>}
        accessibilityLabel="Rent, minus 100 naira, Zenith"
        onPress={onPress}
        testID="two"
      />
    </ThemeProvider>,
  );
  expect(height("one")).toBe(56);
  expect(height("two")).toBe(72);
  await fireEvent.press(
    screen.getByRole("button", { name: "Rent, minus 100 naira, Zenith" }),
  );
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("says over its title which place it's from", async () => {
  await render(
    <ThemeProvider>
      <ListItem
        icon="🏠"
        position="only"
        overline="Travel"
        title="Rent"
        supporting="Zenith"
        accessibilityLabel="Travel, Rent, Zenith"
        testID="row"
      />
    </ThemeProvider>,
  );
  expect(screen.getByText("Travel")).toBeTruthy();
});

test("a group's ends have wide corners, and rows between tight ones", () => {
  expect([0, 1, 2].map((i) => positionOf(i, 3))).toEqual([
    "first",
    "middle",
    "last",
  ]);
  expect(positionOf(0, 1)).toBe("only");
  expect(listItemShape("first")).toMatchObject({
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 4,
  });
  expect(listItemShape("last")).toMatchObject({
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 16,
  });
});

describe("under a finger", () => {
  const touch = {
    persist: () => {},
    currentTarget: { measure: () => {} },
    nativeEvent: { pageX: 0, pageY: 0, touches: [], changedTouches: [] },
  };
  const corner = () =>
    StyleSheet.flatten(screen.getByTestId("row").props.style)
      .borderTopLeftRadius;
  const row = (onPress: () => void) =>
    render(
      <ThemeProvider>
        <ListItem
          icon="🏠"
          position="middle"
          title="Rent"
          accessibilityLabel="Rent"
          onPress={onPress}
          testID="row"
        />
      </ThemeProvider>,
    );

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("a row shows it's pressed once the touch rests on it", async () => {
    await row(jest.fn());
    await fireEvent(screen.getByTestId("row"), "responderGrant", touch);
    expect(corner()).toBe(4);
    await act(async () => jest.advanceTimersByTime(PRESS_DELAY));
    expect(corner()).toBe(16);
  });

  test("a scroll starting on a row neither marks nor presses it", async () => {
    const onPress = jest.fn();
    await row(onPress);
    const target = screen.getByTestId("row");
    await fireEvent(target, "responderGrant", touch);
    await act(async () => jest.advanceTimersByTime(PRESS_DELAY / 2));
    await fireEvent(target, "responderTerminate", touch);
    await act(async () => jest.advanceTimersByTime(PRESS_DELAY * 5));
    expect(corner()).toBe(4);
    expect(onPress).not.toHaveBeenCalled();
  });

  test("a quick tap presses it, without the wait", async () => {
    const onPress = jest.fn();
    await row(onPress);
    const target = screen.getByTestId("row");
    await fireEvent(target, "responderGrant", touch);
    await fireEvent(target, "responderRelease", touch);
    expect(onPress).toHaveBeenCalledTimes(1);
    await act(async () => jest.runAllTimers());
  });
});

test("iOS rows aren't cut to their corners, which costs a mask each frame", async () => {
  await render(
    <ThemeProvider>
      <ListItem
        icon="🏠"
        position="first"
        title="Rent"
        accessibilityLabel="Rent"
        testID="row"
      />
    </ThemeProvider>,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId("row").props.style),
  ).toMatchObject({ overflow: "visible" });
});

test("a row whose press takes its action away isn't left lit", async () => {
  const row = (onPress?: () => void) => (
    <ThemeProvider>
      <ListItem
        icon="🏠"
        position="first"
        title="Export"
        accessibilityLabel="Export"
        onPress={onPress}
        testID="row"
      />
    </ThemeProvider>
  );
  // Pressing it rounds all its corners.
  const corner = () =>
    StyleSheet.flatten(screen.getByTestId("row").props.style)
      .borderBottomLeftRadius;
  await render(row(() => {}));
  await fireEvent(screen.getByTestId("row"), "pressIn");
  expect(corner()).toBe(16);
  await screen.rerender(row());
  await screen.rerender(row(() => {}));
  expect(corner()).toBe(4);
});
