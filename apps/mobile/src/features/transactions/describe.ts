import type {
  Account,
  Transaction,
  TransactionDetail,
} from "@monimata/shared-types";

export type Kind =
  "before" | "transfer" | "split" | "category" | "income" | "review";

/**
 * Where a transaction's money went or came from, and its row's second line. A
 * question mark is MoniMata's: the user hasn't answered it in Review.
 */
export function kindOf(
  tx: Transaction,
  category: string | undefined,
): { kind: Kind; label: string } {
  if (tx.counts === false) {
    return { kind: "before", label: "Before this account started" };
  }
  if (tx.to_review && tx.possible_duplicate_of) {
    return { kind: "review", label: "Added twice?" };
  }
  if (tx.transfer_id) return { kind: "transfer", label: "Transfer" };
  if (tx.is_split) return { kind: "split", label: "Split" };
  if (tx.category_id) {
    const name = category ?? "Category";
    return { kind: "category", label: tx.predicted ? `${name}?` : name };
  }
  if (tx.to_review && tx.amount > 0) {
    return { kind: "review", label: "Refund or income?" };
  }
  // Adjustments MoniMata records (reconciling, closing) and money in with no
  // category belong to Ready to Assign; money out waits for Review.
  return tx.amount > 0 || tx.source === "system"
    ? { kind: "income", label: "Ready to Assign" }
    : { kind: "review", label: "To review" };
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

/**
 * The day and time picked in the form ("HH:MM"), as a moment. This very
 * minute is now, seconds and all, so what's added first stays first.
 */
export function momentOn(
  day: string,
  time: string,
  now: Date = new Date(),
): Date {
  if (day === dayOf(now) && time === timeOf(now)) return now;
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}

/** A moment's calendar day on the phone's clock, "YYYY-MM-DD". */
export function dayOf(moment: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** A moment's time on the phone's clock, "HH:MM". */
export function timeOf(moment: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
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
