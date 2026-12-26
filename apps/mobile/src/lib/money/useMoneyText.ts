// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useAmountsHidden } from "@/lib/preferences/amounts";

import { formatMoney, hiddenMoney, spokenMoney } from "./format";

/**
 * Amounts as text that follows the hide-amounts setting, for where `<Amount>`
 * can't go: a chip or button, a sheet's subtitle, a screen-reader label.
 */
export function useMoneyText(currency: string) {
  const hidden = useAmountsHidden((state) => state.hidden);
  return {
    /** For words that read better without the amount than with dots. */
    hidden,
    /** To look at: "₦2,500.00", or "₦••••••". */
    shown: (amount: number) =>
      hidden ? hiddenMoney(currency) : formatMoney(amount, currency),
    /** To hear: "2,500 Nigerian Naira", or "amount hidden". */
    spoken: (amount: number) =>
      hidden ? "amount hidden" : spokenMoney(amount, currency),
  };
}
