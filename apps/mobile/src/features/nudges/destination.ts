import type { Href } from "expo-router";

/**
 * Where a nudge leads: a target nudge about a category to the
 * category's detail, budget nudges to the Plan, one about an account to
 * the account, other account ones to Accounts. Transaction and settings nudges have nowhere to go until those
 * steps land, so opening one only marks it read.
 */
export function destinationOf(
  screen: string | null | undefined,
  categoryId?: string | null,
  accountId?: string | null,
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
    default:
      return null;
  }
}

/** A category's detail stacks on top of where the user was; the tabs are gone back to. */
export function stacks(destination: Href): boolean {
  return typeof destination !== "string";
}
