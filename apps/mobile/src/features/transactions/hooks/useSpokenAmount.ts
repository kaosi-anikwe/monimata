// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { spokenMoney } from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";

/** An amount as a screen reader says it in a row, unless amounts are hidden. */
export function useSpokenAmount(): (
  amount: number,
  currency: string,
) => string {
  const hidden = useAmountsHidden((state) => state.hidden);
  return (amount, currency) =>
    hidden ? "Amount hidden" : spokenMoney(amount, currency);
}
