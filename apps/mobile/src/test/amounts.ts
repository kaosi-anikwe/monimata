// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { screen } from "@testing-library/react-native";

const AMOUNT = /₦\d|\d Nigerian Naira/;

/** Every amount on screen, seen or spoken, for checking that none is while amounts are hidden. */
export function amountsOnScreen(): string[] {
  const found: string[] = [];
  const look = (node: unknown): void => {
    if (typeof node === "string") {
      if (AMOUNT.test(node)) found.push(node);
    } else if (Array.isArray(node)) {
      // Text in pieces ("of ", "₦4,000.00") is read as one.
      const words = node.filter((n) => typeof n === "string").join("");
      if (AMOUNT.test(words)) found.push(words);
      node.filter((n) => typeof n !== "string").forEach(look);
    } else if (node && typeof node === "object") {
      const { props, children } = node as {
        props?: Record<string, unknown>;
        children?: unknown;
      };
      Object.values(props ?? {})
        .filter((value) => typeof value === "string")
        .forEach(look);
      look(children);
    }
  };
  look(screen.toJSON());
  return found;
}
