// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  Account,
  Plan,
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
    return { kind: "before", label: "Before starting balance" };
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

/** The user gave it to MoniMata, so its description is theirs to change. */
export function isFromUser(tx: Transaction): boolean {
  return tx.source === "manual" || tx.source === "receipt";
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
      return `From a ${bank} alert`;
    case "receipt":
      return "From a receipt";
    default:
      return "Added by hand";
  }
}

/**
 * Who added the transaction and who confirmed it, for a plan with more than
 * one person in it. Someone no longer in the plan has no name here.
 */
export function whoDidIt(
  tx: Pick<Transaction, "created_by" | "confirmed_by">,
  members: Plan["members"],
  me: string | null,
): { who: string; did: string }[] {
  const { created_by: added, confirmed_by: confirmed } = tx;
  const others = [
    ...members.map((member) => member.user_id),
    ...[added, confirmed].filter((id) => id != null),
  ].some((id) => id !== me);
  if (!others) return [];
  const name = (id: string) =>
    id === me
      ? "You"
      : (members.find((member) => member.user_id === id)?.name ??
        "Someone who has left the plan");
  if (added && added === confirmed) {
    return [{ who: name(added), did: "Added and confirmed by" }];
  }
  return [
    ...(added ? [{ who: name(added), did: "Added by" }] : []),
    ...(confirmed ? [{ who: name(confirmed), did: "Confirmed by" }] : []),
  ];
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
