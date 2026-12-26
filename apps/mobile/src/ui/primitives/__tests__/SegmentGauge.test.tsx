// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { SegmentGauge, sweepsOf } from "../SegmentGauge";

test("draws a segment per share, and reads as one", async () => {
  await render(
    <SegmentGauge
      segments={[
        { value: 30, color: "#7C8DA6" },
        { value: 0, color: "#A8E063" },
        { value: 10, color: "#2D6A2D" },
      ]}
      accessibilityLabel="Everyday Spendings"
      testID="gauge"
    >
      <Text>Available</Text>
    </SegmentGauge>,
  );
  expect(
    screen.getByRole("image", { name: "Everyday Spendings" }),
  ).toBeTruthy();
  expect(screen.getByText("Available")).toBeTruthy();
  // The empty share draws nothing.
  expect(screen.getAllByTestId("gauge-segment")).toHaveLength(2);
});

test("with nothing to split, it's an empty track", async () => {
  await render(
    <SegmentGauge
      segments={[]}
      accessibilityLabel="Nothing yet"
      testID="gauge"
    />,
  );
  expect(screen.getByTestId("gauge-track")).toBeTruthy();
  expect(screen.queryByTestId("gauge-segment")).toBeNull();
});

test("a share too small to show takes a dot's room from the others", () => {
  expect(sweepsOf([1, 3], 160, 8)).toEqual([40, 120]);
  // Under a dot's width it would cover the gap beside it.
  expect(sweepsOf([1, 999], 160, 8)).toEqual([8, 152]);
  // Raising one can push another under.
  const raised = sweepsOf([1, 53, 1000], 160, 8);
  expect(raised[0]).toBe(8);
  expect(raised[1]).toBeGreaterThanOrEqual(8);
  expect(raised.reduce((a, b) => a + b, 0)).toBeCloseTo(160);
  expect(sweepsOf([5], 180, 8)).toEqual([180]);
  expect(sweepsOf([], 180, 8)).toEqual([]);
});
