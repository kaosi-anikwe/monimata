import { Text, type TextProps, type TextTone } from "./Text";

const MINUS = "\u2212";

export type AmountSign = "negative" | "always";

export type FormatNairaOptions = {
  /** Show kobo (".00"). Defaults to true; headline balances drop them. */
  decimals?: boolean;
  /** `negative`: only "−". `always`: "+" on positive amounts too (inflows). */
  sign?: AmountSign;
};

/** Formats kobo as naira: 1845000 → "₦18,450.00", -1845000 → "−₦18,450.00". */
export function formatNaira(
  kobo: number,
  { decimals = true, sign = "negative" }: FormatNairaOptions = {},
): string {
  const negative = kobo < 0;
  const abs = Math.abs(Math.round(kobo));
  const naira = decimals ? Math.floor(abs / 100) : Math.round(abs / 100);
  const grouped = String(naira).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = decimals ? `.${String(abs % 100).padStart(2, "0")}` : "";
  const prefix = negative ? MINUS : sign === "always" && kobo > 0 ? "+" : "";
  return `${prefix}₦${grouped}${fraction}`;
}

/** Spoken form for screen readers: "minus 18,450 naira 50 kobo". */
export function spokenNaira(kobo: number): string {
  const abs = Math.abs(Math.round(kobo));
  const naira = String(Math.floor(abs / 100)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ",",
  );
  const k = abs % 100;
  return `${kobo < 0 ? "minus " : ""}${naira} naira${k ? ` ${k} kobo` : ""}`;
}

export type AmountProps = Omit<TextProps, "children" | "tone"> &
  FormatNairaOptions & {
    /** Amount in kobo, as the API sends it. */
    kobo: number;
    /**
     * Colour. Defaults to `primary`. `signed` colours inflows green and
     * leaves outflows primary; pass `danger` / `warning` for overspent states.
     */
    tone?: TextTone | "signed";
    /** Replaces the digits with dots (Ready to Assign show/hide). */
    hidden?: boolean;
  };

/** Naira amount with tabular figures. */
export function Amount({
  kobo,
  decimals,
  sign,
  tone = "primary",
  hidden = false,
  variant = "bodyStrong",
  style,
  ...props
}: AmountProps) {
  const resolvedTone: TextTone =
    tone === "signed" ? (kobo > 0 ? "positive" : "primary") : tone;
  return (
    <Text
      variant={variant}
      tone={resolvedTone}
      accessibilityLabel={hidden ? "Amount hidden" : spokenNaira(kobo)}
      style={[{ fontVariant: ["tabular-nums"] }, style]}
      {...props}
    >
      {hidden ? "₦••••••" : formatNaira(kobo, { decimals, sign })}
    </Text>
  );
}
