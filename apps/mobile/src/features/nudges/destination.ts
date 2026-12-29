// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Nudge } from "@monimata/shared-types";
import type { Href } from "expo-router";

/** The latest alerts waiting for an account, when an update doesn't say which. */
export const ANY_HELD = "latest";

/** What a nudge is about, beyond the screen it names. */
export type About = {
  categoryId?: string | null;
  accountId?: string | null;
  transactionId?: string | null;
  planId?: string | null;
  inviteCode?: string | null;
  /** The alerts waiting for an account, or ANY_HELD. */
  heldKey?: string | null;
};

/**
 * Where a nudge leads: a target nudge about a category to the category's
 * detail, budget nudges to the Plan, one about an account or a transaction
 * to it, one about alerts waiting for an account to placing them, one with something to review to Review, one about the user's AI key to
 * its settings, one about who shares a plan to that, and the others to the list
 * they belong to. Settings has no
 * screen yet, so opening one of those only marks it read.
 */
export function destinationOf(
  screen: string | null | undefined,
  {
    categoryId,
    accountId,
    transactionId,
    planId,
    inviteCode,
    heldKey,
  }: About = {},
): Href | null {
  switch (screen) {
    case "target":
      return categoryId
        ? { pathname: "/category/[id]", params: { id: categoryId } }
        : "/";
    case "budget":
      return "/";
    case "accounts":
      if (heldKey) return { pathname: "/accounts", params: { held: heldKey } };
      return accountId
        ? { pathname: "/account/[id]", params: { id: accountId } }
        : "/accounts";
    case "transaction":
    case "transactions":
      return transactionId
        ? { pathname: "/transaction/[id]", params: { id: transactionId } }
        : // The moment has the tab start afresh, not on an earlier search.
          { pathname: "/transactions", params: { at: String(Date.now()) } };
    case "review":
      return transactionId
        ? { pathname: "/review", params: { first: transactionId } }
        : "/review";
    case "ai_settings":
      return "/ai-settings";
    case "plans":
      return "/plans";
    case "together":
      return planId
        ? { pathname: "/together", params: { plan: planId } }
        : "/plans";
    case "invite":
      return inviteCode
        ? { pathname: "/join", params: { code: inviteCode } }
        : null;
    default:
      return null;
  }
}

/**
 * Whether what a nudge leads to is inside its plan, which then opens. One about
 * who shares a plan leaves the user in theirs: that plan may be locked.
 */
export const isInItsPlan = (screen: string | null | undefined): boolean =>
  screen !== "plans" && screen !== "together" && screen !== "invite";

const TABS: readonly string[] = ["/", "/transactions", "/accounts"];

/** A detail stacks on top of where the user was; the tabs are gone back to. */
export function stacks(destination: Href): boolean {
  return !TABS.includes(
    typeof destination === "string" ? destination : destination.pathname,
  );
}

/** The held alerts an update is about. Older updates don't say which. */
export function heldKeyOf(
  type: string | null | undefined,
  key: string | null | undefined,
): string | null {
  if (key) return key;
  return type === "alert_held" || type === "alert_held_closed"
    ? ANY_HELD
    : null;
}

/** What a listed nudge is about. */
export function aboutOf(nudge: Nudge): About {
  const context = nudge.context;
  return {
    categoryId: nudge.category_id,
    transactionId: context?.transaction_id,
    accountId:
      context && "account_id" in context ? context.account_id : undefined,
    planId: nudge.plan_id,
    inviteCode:
      context && "invite_code" in context ? context.invite_code : undefined,
    heldKey: heldKeyOf(
      nudge.trigger_type,
      context && "held_key" in context ? context.held_key : null,
    ),
  };
}
