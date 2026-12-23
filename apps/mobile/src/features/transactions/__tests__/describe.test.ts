import { groupDigits, dayOf, momentOn, typed } from "../describe";
import { leftToSplit, linesReady, newLine } from "../components/SplitLines";
import { daysOf } from "@/features/plan/month";

test("an amount is grouped as it's typed", () => {
  expect(groupDigits("12500")).toBe("12,500");
  expect(groupDigits("12,5000")).toBe("125,000");
  expect(groupDigits("1000.5")).toBe("1,000.5");
  expect(groupDigits(".5")).toBe("0.5");
  expect(groupDigits("007")).toBe("7");
  expect(groupDigits("1.2.3")).toBe("1.23");
  expect(typed(-2_500_500)).toBe("2,500.5");
});

test("a picked day is saved as now for today, noon for another", () => {
  const now = new Date(2026, 11, 23, 16, 30);
  expect(momentOn("2026-12-23", undefined, now)).toBe(now.toISOString());
  expect(momentOn("2026-12-20", undefined, now)).toBe(
    new Date(2026, 11, 20, 12).toISOString(),
  );
});

test("moving a transaction's day keeps its time, but never later than now", () => {
  const now = new Date(2026, 11, 23, 16, 30);
  const was = new Date(2026, 11, 20, 21, 5);
  expect(momentOn("2026-12-19", was, now)).toBe(
    new Date(2026, 11, 19, 21, 5).toISOString(),
  );
  expect(momentOn("2026-12-23", was, now)).toBe(now.toISOString());
  expect(dayOf(was)).toBe("2026-12-20");
});

test("a split is ready when every line is filled in and nothing is left", () => {
  const lines = [newLine("a", 3_000_000), newLine("b", 1_000_000)];
  expect(leftToSplit(lines, 5_000_000, "NGN")).toBe(1_000_000);
  expect(linesReady(lines, 5_000_000, "NGN")).toBe(false);
  expect(linesReady(lines, 4_000_000, "NGN")).toBe(true);
  expect(
    linesReady([lines[0]!, newLine(null, 1_000_000)], 4_000_000, "NGN"),
  ).toBe(false);
  expect(linesReady([newLine("a", 4_000_000)], 4_000_000, "NGN")).toBe(false);
});

test("a month's days run to its last", () => {
  expect(daysOf("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  expect(daysOf("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
});
