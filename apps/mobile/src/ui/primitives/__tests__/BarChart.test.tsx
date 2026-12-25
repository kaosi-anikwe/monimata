import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { BarChart, type ChartColumn } from "../BarChart";

const columns: ChartColumn[] = [
  { key: "nov", label: "Nov", value: 100, accessibilityLabel: "November, 100" },
  { key: "dec", label: "Dec", value: -50, accessibilityLabel: "December, −50" },
  {
    key: "jan",
    label: "Jan",
    sublabel: "2027",
    value: 0,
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
        { ...columns[0], value: 10_000 },
        { ...columns[1], value: 1 },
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
