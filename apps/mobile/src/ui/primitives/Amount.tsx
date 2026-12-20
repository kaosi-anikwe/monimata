import { currency as currencyOf } from "@/lib/money/currencies";
import {
  formatMoney,
  spokenMoney,
  type FormatMoneyOptions,
} from "@/lib/money/format";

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
    /** Replaces the digits with dots (Ready to Assign show/hide). */
    hidden?: boolean;
  };

/** An amount in the plan's currency, with tabular figures. */
export function Amount({
  amount,
  currency,
  decimals,
  sign,
  tone = "primary",
  hidden = false,
  variant = "bodyStrong",
  style,
  ...props
}: AmountProps) {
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
        ? `${currencyOf(currency).symbol}••••••`
        : formatMoney(amount, currency, { decimals, sign })}
    </Text>
  );
}
