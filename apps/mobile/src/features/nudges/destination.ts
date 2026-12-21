import type { Href } from "expo-router";

/**
 * Where a nudge leads (Q96): budget and target nudges to the Plan (a target
 * nudge to its category's detail once 7i builds it), account ones to
 * Accounts. Transaction and settings nudges have nowhere to go until those
 * steps land, so opening one only marks it read.
 */
export function destinationOf(screen: string | null | undefined): Href | null {
  switch (screen) {
    case "budget":
    case "target":
      return "/";
    case "accounts":
      return "/accounts";
    default:
      return null;
  }
}
