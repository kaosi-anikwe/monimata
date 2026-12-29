// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, render } from "@testing-library/react-native";
import { AccessibilityInfo, Text } from "react-native";

import { useReadOut } from "../useReadOut";

const sent = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
const enabled = jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled");

function Card({ name, onArrival }: { name: string; onArrival?: boolean }) {
  const ref = useReadOut(name, { onArrival });
  return <Text ref={ref}>{name}</Text>;
}

const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(400);
  });

beforeEach(() => {
  jest.useFakeTimers();
  sent.mockReset();
  enabled.mockResolvedValue(true);
});
afterEach(() => jest.useRealTimers());

test("what comes next is read out, and what was there first is not", async () => {
  const { rerender } = await render(<Card name="Uber" />);
  await settle();
  expect(sent).not.toHaveBeenCalled();
  await rerender(<Card name="Shoprite" />);
  await settle();
  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent).toHaveBeenCalledWith(expect.anything(), "focus");
  await rerender(<Card name="Shoprite" />);
  await settle();
  expect(sent).toHaveBeenCalledTimes(1);
});

test("a page can be read out on arrival", async () => {
  await render(<Card name="Your bills" onArrival />);
  await settle();
  expect(sent).toHaveBeenCalledTimes(1);
});

test("without a screen reader nothing moves", async () => {
  enabled.mockResolvedValue(false);
  await render(<Card name="Your bills" onArrival />);
  await settle();
  expect(sent).not.toHaveBeenCalled();
});
