// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What each widget says, from what the app knows. Amounts always show, even
 * when the app hides or locks them: a widget is for a quick glance, and one
 * that hides its figures says nothing.
 */
import type { BudgetCategory, BudgetResponse } from "@monimata/shared-types";

import { formatMoney } from "@/lib/money/format";

import { quickCapture, TITLES } from "./starting";
import type { WidgetName, WidgetRow, WidgetTone, WidgetView } from "./types";

export type Facts = {
  /** `ready`: there's a plan to show. Otherwise, why there isn't. */
  state: "ready" | "signedOut" | "locked";
  currency: string;
  month: string;
  /** Each is undefined until the phone has read it. */
  budget?: BudgetResponse;
  priorityIds?: readonly string[];
  toReview?: number;
  streak?: { days: number; lit: boolean; day: string };
  /** The category the user chose instead of Ready to Assign. */
  categoryId: string | null;
};

const link = (path: string) => `monimata-mobile://${path}`;

const LINES = {
  signedOut: "Open MoniMata to get started.",
  locked: "This plan is locked. Open MoniMata to see why.",
  unread: "Open MoniMata to see this.",
};

export function viewsOf(facts: Facts): Record<WidgetName, WidgetView> {
  const { budget, state } = facts;
  const line = (name: WidgetName, text: string): WidgetView => ({
    title: TITLES[name],
    url: link(name === "ToReview" && state === "ready" ? "review" : ""),
    line: text,
  });
  const why = state === "ready" ? LINES.unread : LINES[state];
  const ready = state === "ready";
  const shown = ready && budget ? shownCategories(budget) : null;
  return {
    ToReview:
      ready && facts.toReview !== undefined
        ? toReview(facts.toReview, facts.streak)
        : line("ToReview", why),
    Available:
      shown && budget
        ? available(facts, budget, shown)
        : line("Available", why),
    TopPriorities:
      shown && facts.priorityIds
        ? topPriorities(facts, shown, facts.priorityIds)
        : line("TopPriorities", why),
    QuickCapture: quickCapture,
    EverydaySpendings:
      shown && budget
        ? everyday(facts, budget, shown)
        : line("EverydaySpendings", why),
  };
}

function shownCategories(budget: BudgetResponse): Map<string, BudgetCategory> {
  return new Map(
    budget.groups
      .filter((group) => !group.is_hidden)
      .flatMap((group) => group.categories)
      .filter((category) => !category.is_hidden)
      .map((category) => [category.id, category]),
  );
}

const pick = (
  shown: ReadonlyMap<string, BudgetCategory>,
  ids: readonly string[],
) => ids.flatMap((id) => shown.get(id) ?? []);

const nameOf = ({ emoji, name }: BudgetCategory) =>
  emoji ? `${emoji} ${name}` : name;

const toneOf = (available: number): WidgetTone =>
  available < 0 ? "danger" : "primary";

function toReview(count: number, streak: Facts["streak"]): WidgetView {
  return {
    title: TITLES.ToReview,
    url: link("review"),
    headline: {
      text: count === 0 ? "All done" : String(count),
      tone: "primary",
    },
    line:
      count === 0
        ? "Nothing to review"
        : count === 1
          ? "transaction"
          : "transactions",
    ...(streak && streak.days > 0
      ? {
          streak: {
            text: `${streak.days}-day streak`,
            lit: streak.lit,
            day: streak.day,
          },
        }
      : {}),
  };
}

/** Ready to Assign, or the chosen category while the Plan still shows it. */
function available(
  facts: Facts,
  budget: BudgetResponse,
  shown: ReadonlyMap<string, BudgetCategory>,
): WidgetView {
  const category = facts.categoryId ? shown.get(facts.categoryId) : undefined;
  const amount = category ? category.available : budget.tbb;
  return {
    title: category ? nameOf(category) : TITLES.Available,
    url: link(category ? `category/${category.id}` : ""),
    headline: {
      text: formatMoney(amount, facts.currency),
      tone: toneOf(amount),
    },
    ...(category ? { line: "Available" } : {}),
    month: facts.month,
  };
}

function topPriorities(
  facts: Facts,
  shown: ReadonlyMap<string, BudgetCategory>,
  ids: readonly string[],
): WidgetView {
  const rows = pick(shown, ids).map((category): WidgetRow => ({
    id: category.id,
    name: nameOf(category),
    amount: formatMoney(category.available, facts.currency),
    tone: toneOf(category.available),
    url: link(`category/${category.id}`),
  }));
  return {
    title: TITLES.TopPriorities,
    url: link(""),
    month: facts.month,
    ...(rows.length > 0
      ? { rows }
      : { line: "Choose yours in the plan's Spotlight." }),
  };
}

function everyday(
  facts: Facts,
  budget: BudgetResponse,
  shown: ReadonlyMap<string, BudgetCategory>,
): WidgetView {
  const rows = pick(shown, budget.everyday?.category_ids ?? []).map(
    (category): WidgetRow => {
      const spent = Math.max(0, -category.activity);
      const { progress } = category;
      const funded = progress.spent + progress.available + progress.overspent;
      const over = category.available < 0;
      return {
        id: category.id,
        name: nameOf(category),
        amount: formatMoney(spent, facts.currency),
        tone: over ? "warning" : "primary",
        bar: {
          share: funded > 0 ? Math.min(1, spent / funded) : 1,
          color: over ? "warning" : "lime",
        },
        url: link(`category/${category.id}`),
      };
    },
  );
  const left = budget.everyday?.available ?? 0;
  return {
    title: TITLES.EverydaySpendings,
    url: link(""),
    month: facts.month,
    ...(rows.length > 0
      ? {
          headline: {
            text: `${formatMoney(left, facts.currency)} available`,
            tone: toneOf(left),
          },
          rows,
        }
      : { line: "Nothing spent yet this month." }),
  };
}
