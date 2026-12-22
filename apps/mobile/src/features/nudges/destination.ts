import type { Href } from "expo-router";

/**
 * Where a nudge leads (Q96): a target nudge about a category to the
 * category's detail (Q126), budget nudges to the Plan, account ones to
 * Accounts. Transaction and settings nudges have nowhere to go until those
 * steps land, so opening one only marks it read.
 */
export function destinationOf(
  screen: string | null | undefined,
  categoryId?: string | null,
): Href | null {
  switch (screen) {
    case "target":
      return categoryId
        ? { pathname: "/category/[id]", params: { id: categoryId } }
        : "/";
    case "budget":
      return "/";
    case "accounts":
      return "/accounts";
    default:
      return null;
  }
}

/** A category's detail stacks on top of where the user was; the tabs are gone back to. */
export function stacks(destination: Href): boolean {
  return typeof destination !== "string";
}
