// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Plan, Transaction } from "@monimata/shared-types";

import { dayOf, kindOf, momentOn, timeOf, whoDidIt } from "../describe";
import { leftToSplit, linesReady, newLine } from "../components/SplitLines";
import { daysOf } from "@/features/plan/month";

test("a day and time are that moment, and this very minute is now", () => {
  const now = new Date(2026, 11, 23, 16, 30, 42);
  expect(momentOn("2026-12-23", "16:30", now)).toBe(now);
  expect(momentOn("2026-12-23", "16:29", now)).toEqual(
    new Date(2026, 11, 23, 16, 29),
  );
  expect(momentOn("2026-12-20", "21:05", now)).toEqual(
    new Date(2026, 11, 20, 21, 5),
  );
  expect(dayOf(now)).toBe("2026-12-23");
  expect(timeOf(new Date(2026, 11, 20, 9, 5))).toBe("09:05");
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

test("a row asks what Review will, until the user has answered", () => {
  const tx = (more: Partial<Transaction>) =>
    ({ amount: -5_000_000, counts: true, ...more }) as Transaction;
  const label = (more: Partial<Transaction>) => kindOf(tx(more), "Fuel").label;
  const waits = { to_review: true };
  expect(label({ ...waits, category_id: "fuel", predicted: true })).toBe(
    "Fuel?",
  );
  expect(label({ category_id: "fuel" })).toBe("Fuel");
  expect(label(waits)).toBe("To review");
  expect(label({ ...waits, amount: 5_000_000 })).toBe("Refund or income?");
  expect(label({ amount: 5_000_000 })).toBe("Ready to Assign");
  expect(
    label({ ...waits, category_id: "fuel", possible_duplicate_of: "t0" }),
  ).toBe("Added twice?");
});

test("who added and confirmed it, once there's more than one person", () => {
  const member = (user_id: string, name: string) =>
    ({ user_id, name }) as Plan["members"][number];
  const [ada, bola] = [member("a", "Ada"), member("b", "Bola")];
  const both = [ada!, bola!];
  const says = (
    created_by: string | null,
    confirmed_by: string | null,
    members = both,
  ) =>
    whoDidIt({ created_by, confirmed_by }, members, "a").map(
      ({ who, did }) => `${did} ${who}`,
    );
  expect(says("a", "b")).toEqual(["Added by You", "Confirmed by Bola"]);
  expect(says("b", "b")).toEqual(["Added and confirmed by Bola"]);
  expect(says("b", null)).toEqual(["Added by Bola"]);
  // MoniMata added it.
  expect(says(null, "a")).toEqual(["Confirmed by You"]);
  expect(says(null, null)).toEqual([]);
  // Alone in the plan, it can only be the user, unless someone has left.
  expect(says("a", "a", [ada!])).toEqual([]);
  expect(says("b", "a", [ada!])).toEqual([
    "Added by Someone who has left the plan",
    "Confirmed by You",
  ]);
});
