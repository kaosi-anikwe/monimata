// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { budget, category } from "@/test/budget";

import { hiddenGroup, inView, planSections, viewCounts } from "../views";

const groups = budget("2026-12").groups;

test("each view picks categories by the API's flags", () => {
  const rent = category("rent", "Rent", {
    assigned: 5_000,
    required_this_month: 0,
    overfunded: true,
  });
  const snoozed = category("gym", "Gym", { snoozed: true });
  const short = category("power", "Power", { required_this_month: 2_000 });
  expect(inView("overfunded", rent)).toBe(true);
  expect(inView("available", rent)).toBe(true);
  expect(inView("underfunded", rent)).toBe(false);
  expect(inView("underfunded", short)).toBe(true);
  expect(inView("snoozed", snoozed)).toBe(true);
  expect(inView("all", snoozed)).toBe(true);
});

test("All lists every group and gathers hidden categories", () => {
  const { groups: shown, hidden } = planSections(groups, "all");
  expect(shown.map((g) => g.name)).toEqual(["Bills", "Everyday"]);
  expect(shown[0]!.categories.map((c) => c.name)).not.toContain("Old gym");
  expect(hidden.map((c) => c.name)).toEqual(["Old gym"]);
  expect(hiddenGroup(hidden)).toMatchObject({ id: "hidden", name: "Hidden" });
});

test("a view drops groups it empties, and hidden categories", () => {
  const { groups: shown, hidden } = planSections(groups, "underfunded");
  expect(shown.map((g) => g.name)).toEqual(["Bills"]);
  expect(shown[0]!.categories.map((c) => c.name)).toEqual(["Internet & Data"]);
  expect(hidden).toEqual([]);
});

test("counts leave hidden categories out", () => {
  expect(viewCounts(groups)).toEqual({
    all: 4,
    underfunded: 1,
    overfunded: 0,
    available: 2,
    snoozed: 0,
  });
});
