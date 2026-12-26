// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What a category row says about its month: the status line, and the ring
 * or bar. Every figure comes from the API
 * (ADR 0002); this only decides how to show them.
 */
import type { BudgetCategory } from "@monimata/shared-types";

import type { ProgressTone } from "@/ui";

export type CategoryState =
  /** Available is below zero. */
  | { kind: "overspent"; amount: number }
  /** A target still needs money this month. */
  | { kind: "underfunded"; amount: number }
  /** A target has all it needs this month. */
  | { kind: "funded" }
  /** No target, nothing assigned, carried over or spent. */
  | { kind: "unassigned" }
  /** No target; money was given and some of it spent. */
  | { kind: "spent"; amount: number }
  /** No target; money is there and none of it spent. */
  | { kind: "ready" }
  /** Its target is snoozed this month. */
  | { kind: "snoozed" };

export type CategoryLook = {
  state: CategoryState;
  /** How full the ring is, 0 to 1. */
  ring: number;
  /** The ring's and the bar's colour. */
  tone: ProgressTone;
  /** What the bar draws, from the API. */
  progress: BudgetCategory["progress"];
};

export function categoryLook(category: BudgetCategory): CategoryLook {
  const { available, activity, progress } = category;
  const spending = Math.max(0, -activity);
  const funded = progress.spent + progress.available;
  // Without a target, or one whose need this month can't be worked out.
  const hasTarget = category.required_this_month != null;
  const required = category.required_this_month ?? 0;

  if (available < 0) {
    return {
      state: { kind: "overspent", amount: -available },
      ring: 1,
      tone: "danger",
      progress,
    };
  }
  if (category.snoozed) {
    return {
      state: { kind: "snoozed" },
      ring: funded > 0 ? 1 : 0,
      tone: "positive",
      progress,
    };
  }
  if (hasTarget) {
    if (required > 0) {
      return {
        state: { kind: "underfunded", amount: required },
        ring: funded / (funded + progress.needed),
        tone: "warning",
        progress,
      };
    }
    return { state: { kind: "funded" }, ring: 1, tone: "positive", progress };
  }
  if (funded === 0 && spending === 0) {
    return {
      state: { kind: "unassigned" },
      ring: 0,
      tone: "positive",
      progress,
    };
  }
  // Without a target, the ring shows how much of the month's money is spent.
  return {
    state:
      spending > 0 ? { kind: "spent", amount: spending } : { kind: "ready" },
    ring: funded > 0 ? progress.spent / funded : 1,
    tone: "positive",
    progress,
  };
}

/** The Available pill's colour, as YNAB colours it. */
export type PillTone = "danger" | "warning" | "positive" | "neutral";

/**
 * The pill's colour for an Available of `amount`: red below zero, amber
 * while a target still needs money, green with money in it, grey at zero.
 * Called with the category's own Available it gives the row's colour; called
 * with the figures an Available rolls through after money moves, it gives
 * the colours it passes on the way (a monthly target's need falls as its
 * Available rises, so Available + need is the point it's funded).
 */
export function pillTone(amount: number, category: BudgetCategory): PillTone {
  if (amount < 0) return "danger";
  const required = category.required_this_month;
  if (required != null && amount < category.available + required) {
    return "warning";
  }
  return amount > 0 ? "positive" : "neutral";
}
