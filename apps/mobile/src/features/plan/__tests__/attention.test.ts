// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";

import { budget } from "@/test/budget";

import { alertsOf, attentionOf, rowsOf } from "../attention";

const MONTH = "2026-12";

test("finds what needs the user, leaving hidden categories out", () => {
  const month = budget(MONTH);
  month.groups[0]!.categories[3]!.available = -1_000_000; // hidden Old gym
  const attention = attentionOf(month);
  expect(attention.overAssigned).toBe(0);
  expect(attention.overspent.map((c) => c.id)).toEqual(["eating-out"]);
  expect(attention.underfunded.map((c) => c.id)).toEqual(["internet"]);
  expect(attention.needed).toBe(6_500_000);
});

test("the most urgent comes first, and overspending counts each category", () => {
  const month = budget(MONTH, -30_000_000);
  month.groups[0]!.categories[2]!.available = -2_000_000; // Insurance
  const alerts = alertsOf(attentionOf(month));
  expect(alerts.map((a) => a.kind)).toEqual([
    "overAssigned",
    "overspent",
    "underfunded",
  ]);
  expect(alerts[0]).toEqual({ kind: "overAssigned", amount: 30_000_000 });
  expect(alerts.map(rowsOf)).toEqual([1, 2, 1]);
});

test("nothing wrong, no alerts", () => {
  const month = budget(MONTH);
  month.groups[0]!.categories[1]!.required_this_month = 0;
  month.groups[1]!.categories[0]!.available = 0;
  expect(alertsOf(attentionOf(month))).toEqual([]);
});

test("quiet bank alerts come after overspending, a row per account", () => {
  const month = budget(MONTH);
  const quiet = [{ id: "a" }, { id: "b" }] as Account[];
  const alerts = alertsOf(attentionOf(month, quiet));
  expect(alerts.map((a) => a.kind)).toEqual([
    "overspent",
    "quiet",
    "underfunded",
  ]);
  expect(alerts.map(rowsOf)).toEqual([1, 2, 1]);
});

test("reviewing comes first: the rest may be a wrong prediction", () => {
  const alerts = alertsOf(attentionOf(budget(MONTH, -30_000_000), [], 12));
  expect(alerts.map((a) => a.kind)).toEqual([
    "review",
    "overAssigned",
    "overspent",
    "underfunded",
  ]);
  expect(alerts.map(rowsOf)).toEqual([1, 1, 1, 1]);
});
