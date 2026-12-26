// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What a card in Review asks, and what each answer does. */
import type {
  Account,
  ReviewCard,
  ReviewCategory,
  ReviewOffer,
  Transaction,
} from "@monimata/shared-types";

import type { Answer } from "./api/review";

export type Choice = { label: string; answer: Answer };

export type Question = {
  ask: string;
  /** What answering changes, where that isn't plain. */
  detail?: string;
  /** What swiping right says. Null when there's nothing to say yes to. */
  yes: Choice | null;
  no: Choice | null;
  /** Categories offered as chips, next to choosing any other. */
  categories: ReviewCategory[];
  /** Whether it can be filed under any Category instead. */
  canChoose: boolean;
  /** Transactions the question is about, each an answer when there are several. */
  others: { tx: Transaction; answer?: Answer }[];
};

/** The one-tap answer for a transaction or a group: its Prediction, or the
 * Category to add for it. */
export function yesFor(offer: ReviewOffer, ids: string[]): Choice | null {
  if (offer.category) {
    return {
      label: ids.length > 1 ? `Confirm ${ids.length}` : "Confirm",
      answer: { kind: "confirm", ids },
    };
  }
  if (offer.add) {
    return {
      label: `Add ${offer.add.name}`,
      answer: { kind: "add", ids, category: offer.add },
    };
  }
  return null;
}

export function questionOf(
  card: ReviewCard,
  accounts: readonly Account[],
): Question {
  const { transaction: tx, category, suggestions, add } = card;
  const ids = [tx.id];
  const nameOf = (id: string) =>
    accounts.find((a) => a.id === id)?.name ?? "another account";
  const none = { no: null, categories: [], canChoose: false, others: [] };

  switch (card.ask) {
    case "duplicate":
      return {
        ...none,
        ask: "Is this the same payment?",
        detail: "If it is, your bank's one stays, with what you've said here.",
        yes: {
          label: "Yes, the same",
          answer: { kind: "duplicate", id: tx.id, same: true },
        },
        no: {
          label: "No, keep both",
          answer: { kind: "duplicate", id: tx.id, same: false },
        },
        others: card.duplicate_of ? [{ tx: card.duplicate_of }] : [],
      };

    case "transfer": {
      const no: Choice = {
        label: "Not a transfer",
        answer: { kind: "notTransfer", id: tx.id },
      };
      const { to_account_id: to } = card;
      if (to) {
        return {
          ...none,
          ask: `Did this go into ${nameOf(to)}?`,
          detail: "If it did, it isn't spent until you pay with it.",
          yes: {
            label: "Yes, a transfer",
            answer: { kind: "transferTo", id: tx.id, accountId: to },
          },
          no,
        };
      }
      const halves = card.halves.map((half) => ({
        tx: half,
        answer: {
          kind: "transfer",
          id: tx.id,
          matchId: half.id,
        } satisfies Answer,
      }));
      const [only] = halves;
      if (halves.length === 1 && only) {
        return {
          ...none,
          ask: `Did you move this to ${nameOf(only.tx.account_id)}?`,
          detail: "Moving your own money isn't spending.",
          yes: { label: "Yes, a transfer", answer: only.answer },
          no,
          others: [{ tx: only.tx }],
        };
      }
      // Linking the wrong one is worse than a tap more.
      return {
        ...none,
        ask: "Did you move this to one of these?",
        yes: null,
        no,
        others: halves,
      };
    }

    case "refund": {
      const back = category ?? suggestions[0] ?? null;
      return {
        ...none,
        ask: back ? `Is this a refund for ${back.name}?` : "Is this a refund?",
        detail: back
          ? `If it is, ${back.name} gets the money back. If not, it's income.`
          : undefined,
        yes: back
          ? {
              label: "Yes, a refund",
              answer: category
                ? { kind: "confirm", ids }
                : { kind: "categorise", ids, categoryId: back.id },
            }
          : null,
        no: {
          label: "It's income",
          answer: { kind: "categorise", ids, categoryId: null },
        },
        categories: suggestions.filter((c) => c.id !== back?.id),
        canChoose: true,
      };
    }

    case "category":
      return {
        ...none,
        ask: category
          ? `Is this ${category.name}?`
          : add
            ? `Add ${add.name} for this?`
            : "What was this for?",
        detail:
          !category && add
            ? "Your plan has no category for it yet."
            : undefined,
        yes: yesFor(card, ids),
        categories: suggestions,
        canChoose: true,
      };
  }
}
