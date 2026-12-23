import type {
  Account,
  Transaction,
  TransactionDetail,
} from "@monimata/shared-types";

/** A transaction's second line: where its money went or came from. */
export function kindOf(tx: Transaction, names: Map<string, string>): string {
  if (tx.counts === false) return "From before this account started";
  if (tx.transfer_id) return "Transfer";
  if (tx.is_split) return "Split";
  if (tx.category_id) return names.get(tx.category_id) ?? "Category";
  // Adjustments MoniMata records (reconciling, closing) and money in with no
  // category belong to Ready to Assign; money out waits for Review.
  return tx.amount > 0 || tx.source === "system"
    ? "Ready to Assign"
    : "To review";
}

/** One MoniMata made itself, which Reconcile changes rather than Edit. */
export function isOurs(tx: Transaction): boolean {
  return tx.source === "system" || tx.narration === "Starting balance";
}

/** Where the transaction came from, and whether its bank has confirmed it. */
export function sourceLine(
  tx: TransactionDetail,
  account: Account | undefined,
): string {
  const bank = account?.institution ?? "bank";
  if (tx.locked) return `Confirmed by your ${bank} statement`;
  if (isOurs(tx)) return "Made by MoniMata";
  if (tx.recorded_half) {
    return account?.bank_slug
      ? `Added by MoniMata until ${bank} reports it`
      : "The other half of a transfer";
  }
  if (tx.from_repeat) {
    return account?.bank_slug
      ? `Added from a repeat until ${bank} reports it`
      : "Added from a repeat";
  }
  switch (tx.source) {
    case "bank_alert":
      return `From your ${bank} alert`;
    case "receipt":
      return "From a receipt";
    default:
      return "Added by hand";
  }
}

/** A day picked in the form, as the moment to save: now for today, and noon for
 * another day, unless it's keeping the time it had. */
export function momentOn(
  day: string,
  keep?: Date,
  now: Date = new Date(),
): string {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  const time = keep ?? (day === dayOf(now) ? now : null);
  const moment = new Date(
    year,
    month - 1,
    date,
    time?.getHours() ?? 12,
    time?.getMinutes() ?? 0,
    time?.getSeconds() ?? 0,
  );
  // Keeping a late time on today could put it later than now.
  return (moment > now ? now : moment).toISOString();
}

/** A moment's calendar day on the phone's clock, "YYYY-MM-DD". */
export function dayOf(moment: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** Digits as they're typed, with thousands separated: "12500.5" → "12,500.5". */
export function groupDigits(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, "");
  const [whole = "", ...rest] = cleaned.split(".");
  const grouped = whole
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest.length > 0 ? `${grouped || "0"}.${rest.join("")}` : grouped;
}

/** Milliunits as a person would type them: 2_500_500 → "2,500.5". */
export function typed(amount: number): string {
  return groupDigits(String(Math.abs(amount) / 1000));
}
