// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { BarChart, type ChartColumn } from "../BarChart";

const columns: ChartColumn[] = [
  {
    key: "nov",
    label: "Nov",
    values: [100],
    accessibilityLabel: "November, 100",
  },
  {
    key: "dec",
    label: "Dec",
    values: [-50],
    accessibilityLabel: "December, −50",
  },
  {
    key: "jan",
    label: "Jan",
    sublabel: "2027",
    values: [0],
    accessibilityLabel: "January, 0",
  },
];

const show = (more: Partial<Parameters<typeof BarChart>[0]> = {}) => (
  <BarChart
    columns={columns}
    selected={null}
    onSelect={() => {}}
    formatTick={(value) => `${value}k`}
    testID="chart"
    {...more}
  />
);

const bars = () =>
  screen
    .getAllByTestId("chart-bar", { includeHiddenElements: true })
    .map((bar) => StyleSheet.flatten(bar.props.style));

test("bars stand on zero, or hang from it", async () => {
  await render(show());
  const [up, down, none] = bars();
  // −50 to 100, so zero is two thirds of the way down 200.
  expect(up.top).toBeCloseTo(0);
  expect(up.height).toBeCloseTo(133.33, 1);
  expect(down.top).toBeCloseTo(133.33, 1);
  expect(down.height).toBeCloseTo(66.67, 1);
  expect(none.height).toBe(0);
  expect(screen.getByText("2027")).toBeTruthy();
});

test("a value too small to draw to scale still shows", async () => {
  await render(
    show({
      columns: [
        { ...columns[0], values: [10_000] },
        { ...columns[1], values: [1] },
      ],
    }),
  );
  expect(bars()[1].height).toBe(2);
});

test("a tap chooses a column, and again lets it go", async () => {
  const onSelect = jest.fn();
  await render(show({ onSelect }));
  await fireEvent.press(screen.getByRole("button", { name: "November, 100" }));
  expect(onSelect).toHaveBeenLastCalledWith("nov");

  await screen.rerender(show({ onSelect, selected: "nov" }));
  const nov = screen.getByRole("button", { name: "November, 100" });
  expect(nov).toBeSelected();
  expect(bars().map((bar) => bar.opacity)).toEqual([1, 0.4, 0.4]);
  await fireEvent.press(nov);
  expect(onSelect).toHaveBeenLastCalledWith(null);
});

test("the average crosses the chart at its height", async () => {
  await render(show({ average: 50 }));
  const line = screen.getByTestId("chart-average");
  expect(StyleSheet.flatten(line.props.style).top).toBeCloseTo(66.67 - 0.75, 1);

  await screen.rerender(show({ average: null }));
  expect(screen.queryByTestId("chart-average")).toBeNull();
});

test("gridlines without a label leave out the axis", async () => {
  await render(show());
  // Twice for the longest, which sets the axis's width.
  expect(
    screen.getAllByText(/k$/, { includeHiddenElements: true }).length,
  ).toBeGreaterThan(3);
  await screen.rerender(show({ formatTick: () => "" }));
  expect(screen.queryByText(/k$/, { includeHiddenElements: true })).toBeNull();
});

test("two values stand side by side, or share a place", async () => {
  const both = {
    columns: [
      { ...columns[0], values: [100, 50] },
      { ...columns[1], values: [40, -100] },
    ],
    series: ["slate", "danger"] as const,
  };
  await render(show(both));
  expect(bars().map((bar) => [bar.top, bar.height])).toEqual([
    [0, 100],
    [50, 50],
    [60, 40],
    [100, 100],
  ]);
  const slots = () =>
    new Set(
      screen
        .getAllByTestId("chart-bar", { includeHiddenElements: true })
        .map((bar) => bar.parent),
    ).size;
  expect(slots()).toBe(4);
  await screen.rerender(show({ ...both, stacked: true }));
  expect(slots()).toBe(2);
});

test("zero leaves a sliver where it's a figure of its own", async () => {
  const some = [
    { ...columns[0], values: [100] },
    { ...columns[1], values: [0] },
    { ...columns[2], values: [] },
  ];
  await render(show({ columns: some }));
  expect(bars().map((bar) => bar.height)).toEqual([200, 0]);
  await screen.rerender(show({ columns: some, marksZero: true }));
  expect(bars().map((bar) => bar.height)).toEqual([200, 2]);
});

test("the line passes through the columns that have a place on it", async () => {
  await render(
    show({
      columns: [
        { ...columns[0], line: 100 },
        { ...columns[1], line: null },
        { ...columns[2], line: -50 },
      ],
    }),
  );
  // It waits for the chart's width.
  expect(screen.queryByTestId("chart-line")).toBeNull();
  await fireEvent(
    screen.getByTestId("chart-scroll"),
    "contentSizeChange",
    300,
    240,
  );
  expect(screen.getByTestId("chart-line")).toBeTruthy();
});
