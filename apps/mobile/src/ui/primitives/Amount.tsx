// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  formatMoney,
  hiddenMoney,
  spokenMoney,
  type FormatMoneyOptions,
} from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";

import { Text, type TextProps, type TextTone } from "./Text";

export type AmountProps = Omit<TextProps, "children" | "tone"> &
  FormatMoneyOptions & {
    /** Amount in milliunits, as the API sends it (ADR 0006). */
    amount: number;
    /** The plan's currency (ISO 4217). */
    currency: string;
    /**
     * Colour. Defaults to `primary`. `signed` colours inflows green and
     * leaves outflows primary; pass `danger` / `warning` for overspent states.
     */
    tone?: TextTone | "signed";
    /**
     * Replaces the digits with dots. Defaults to the app-wide hide-amounts
     * setting (`@/lib/preferences/amounts`, the eye on the Plan).
     */
    hidden?: boolean;
  };

/** An amount in the plan's currency, with tabular figures. */
export function Amount({
  amount,
  currency,
  decimals,
  sign,
  tone = "primary",
  hidden: hiddenProp,
  variant = "bodyLarge",
  style,
  ...props
}: AmountProps) {
  const hiddenEverywhere = useAmountsHidden((state) => state.hidden);
  const hidden = hiddenProp ?? hiddenEverywhere;
  const resolvedTone: TextTone =
    tone === "signed" ? (amount > 0 ? "positive" : "primary") : tone;
  return (
    <Text
      variant={variant}
      tone={resolvedTone}
      accessibilityLabel={
        hidden ? "Amount hidden" : spokenMoney(amount, currency)
      }
      style={[{ fontVariant: ["tabular-nums"] }, style]}
      {...props}
    >
      {hidden
        ? hiddenMoney(currency)
        : formatMoney(amount, currency, { decimals, sign })}
    </Text>
  );
}
