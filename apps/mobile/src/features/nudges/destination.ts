import type { Nudge } from "@monimata/shared-types";
import type { Href } from "expo-router";

/** What a nudge is about, beyond the screen it names. */
export type About = {
  categoryId?: string | null;
  accountId?: string | null;
  transactionId?: string | null;
};

/**
 * Where a nudge leads: a target nudge about a category to the category's
 * detail, budget nudges to the Plan, one about an account or a transaction
 * to it, and the others to the list they belong to. Settings has no screen
 * yet, so opening one of those only marks it read.
 */
export function destinationOf(
  screen: string | null | undefined,
  { categoryId, accountId, transactionId }: About = {},
): Href | null {
  switch (screen) {
    case "target":
      return categoryId
        ? { pathname: "/category/[id]", params: { id: categoryId } }
        : "/";
    case "budget":
      return "/";
    case "accounts":
      return accountId
        ? { pathname: "/account/[id]", params: { id: accountId } }
        : "/accounts";
    case "transaction":
    case "transactions":
      return transactionId
        ? { pathname: "/transaction/[id]", params: { id: transactionId } }
        : "/transactions";
    default:
      return null;
  }
}

const TABS: readonly Href[] = ["/", "/accounts"];

/** A detail or a list stacks on top of where the user was; the tabs are gone back to. */
export function stacks(destination: Href): boolean {
  return !TABS.includes(destination);
}

/** What a listed nudge is about. */
export function aboutOf(nudge: Nudge): About {
  const context = nudge.context;
  return {
    categoryId: nudge.category_id,
    transactionId: context?.transaction_id,
    accountId:
      context && "account_id" in context ? context.account_id : undefined,
  };
}
