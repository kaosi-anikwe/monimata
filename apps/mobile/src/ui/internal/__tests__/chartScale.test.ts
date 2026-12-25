import { chartScale } from "../chartScale";

test.each([
  // Round steps that hold the largest value.
  [
    [0, 98_325],
    [0, 25_000, 50_000, 75_000, 100_000],
  ],
  [
    [180, 45],
    [0, 50, 100, 150, 200],
  ],
  [[7], [0, 2, 4, 6, 8]],
  // Below zero gets its own lines.
  [
    [-40, 100],
    [-50, 0, 50, 100],
  ],
  [[-300], [-300, -200, -100, 0]],
])("%p has gridlines at %p", (values, ticks) => {
  const scale = chartScale(values);
  expect(scale.ticks).toEqual(ticks);
  expect([scale.min, scale.max]).toEqual([ticks[0], ticks.at(-1)]);
});

test("nothing to show is a line along the bottom", () => {
  expect(chartScale([0, 0])).toEqual({ min: 0, max: 1, ticks: [0] });
  expect(chartScale([]).ticks).toEqual([0]);
});
