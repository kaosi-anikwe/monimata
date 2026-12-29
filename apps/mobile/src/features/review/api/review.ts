// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Review: what waits for the user, their answers, and undoing one. An answer
 * moves the budget, so each refreshes the rest too. `answers.ts` keeps what the
 * user does on its screen.
 */
import type {
  CategoryToAdd,
  ReviewCard,
  ReviewDone,
  ReviewGroup,
  TransactionEdited,
} from "@monimata/shared-types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { earnStreak } from "@/features/streak";
import { refreshTransactions } from "@/features/transactions/api/transactions";
import { say } from "@/features/transactions/notice";
import { apiQuery, apiRequest, backgroundFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";

export function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

const inPlan = (planId: string) => ({
  params: { path: { plan_id: planId } },
});

/** What the user answers about: what waits in Review, or history from before
 * their accounts started, which only reports use. */
export type Pile = "review" | "history";

const PILES = {
  review: "/plans/{plan_id}/review",
  history: "/plans/{plan_id}/review/history",
} as const;

export const reviewQuery = (planId: string, pile: Pile) =>
  apiQuery(PILES[pile], inPlan(planId));

export function useReview(pile: Pile) {
  const planId = usePlanId();
  return useQuery({ ...reviewQuery(planId, pile), enabled: planId !== "" });
}

export const reviewCountQuery = (planId: string) =>
  apiQuery("/plans/{plan_id}/review/count", inPlan(planId));

/** How many transactions wait in Review; 0 until it's known. */
export function useReviewCount(): number {
  const planId = usePlanId();
  const { data } = useQuery({
    ...reviewCountQuery(planId),
    enabled: planId !== "",
  });
  return data?.count ?? 0;
}

/** How many past transactions could still be sorted, in one account or in all;
 * 0 until it's known. */
export function useHistoryCount(accountId?: string): number {
  const planId = usePlanId();
  const { data } = useQuery({
    ...apiQuery("/plans/{plan_id}/review/history/count", {
      params: {
        path: { plan_id: planId },
        query: accountId ? { account_id: accountId } : {},
      },
    }),
    enabled: planId !== "",
  });
  return data?.count ?? 0;
}

/** What the user can say about transactions in Review. */
export type Answer =
  | { kind: "confirm"; ids: string[] }
  /** A null category is Income. */
  | { kind: "categorise"; ids: string[]; categoryId: string | null }
  /** Files them under a Category the Plan doesn't have yet, adding it. */
  | { kind: "add"; ids: string[]; category: CategoryToAdd }
  | { kind: "transfer"; id: string; matchId: string }
  | { kind: "transferTo"; id: string; accountId: string }
  | { kind: "notTransfer"; id: string }
  | { kind: "duplicate"; id: string; same: boolean }
  /** The same Merchant's others go where this one is. */
  | { kind: "others"; id: string };

export function sendAnswer(
  planId: string,
  answer: Answer,
): Promise<ReviewDone> {
  const plan = inPlan(planId);
  switch (answer.kind) {
    case "confirm":
      return apiRequest("post", "/plans/{plan_id}/review/confirm", {
        ...plan,
        body: { transaction_ids: answer.ids },
      });
    case "categorise":
      return apiRequest("post", "/plans/{plan_id}/review/categorise", {
        ...plan,
        body: { transaction_ids: answer.ids, category_id: answer.categoryId },
      });
    case "add":
      return apiRequest("post", "/plans/{plan_id}/review/categorise", {
        ...plan,
        body: { transaction_ids: answer.ids, add: answer.category.kind },
      });
    case "transfer":
      return apiRequest("post", "/plans/{plan_id}/review/transfer", {
        ...plan,
        body: { transaction_id: answer.id, match_id: answer.matchId },
      });
    case "transferTo":
      return apiRequest("post", "/plans/{plan_id}/review/transfer", {
        ...plan,
        body: { transaction_id: answer.id, account_id: answer.accountId },
      });
    case "notTransfer":
      return apiRequest("post", "/plans/{plan_id}/review/not-transfer", {
        ...plan,
        body: { transaction_id: answer.id },
      });
    case "duplicate":
      return apiRequest("post", "/plans/{plan_id}/review/duplicate", {
        ...plan,
        body: { transaction_id: answer.id, same: answer.same },
      });
    case "others":
      return apiRequest("post", "/plans/{plan_id}/review/others", {
        ...plan,
        body: { transaction_id: answer.id },
      });
  }
}

/** What an answer did, in words. `name` is the one transaction's. */
export function outcome(
  answer: Answer,
  done: ReviewDone,
  name?: string,
): string {
  const what = done.changed === 1 && name ? name : `${done.changed}`;
  switch (answer.kind) {
    case "confirm":
      return done.changed === 1 && name
        ? `${name} confirmed`
        : `${done.changed} confirmed`;
    case "add":
      return `Added ${answer.category.name} for ${what}`;
    case "categorise":
    case "others":
      if (done.category && done.changed === 1 && !name) {
        return `Filed under ${done.category.name}`;
      }
      return done.category
        ? `${what} filed under ${done.category.name}`
        : `${what} stays in Ready to Assign`;
    case "transfer":
    case "transferTo":
      return "Marked as a transfer";
    case "notTransfer":
      return "Not a transfer";
    case "duplicate":
      return answer.same ? "Kept as one payment" : "Kept both";
  }
}

/** Fails when something has changed since. */
export async function undoAnswer(
  planId: string,
  undoId: string,
): Promise<void> {
  await apiRequest("post", "/plans/{plan_id}/review/undo/{undo_id}", {
    params: { path: { plan_id: planId, undo_id: undoId } },
  });
}

async function undo(planId: string, undoId: string): Promise<void> {
  try {
    await undoAnswer(planId, undoId);
    say("Undone");
  } catch (error) {
    say(errorMessage(error));
  }
  void refreshTransactions(queryClient);
}

/** Says what an answer outside Review did, with Undo. */
function sayDone(
  planId: string,
  answer: Answer,
  done: ReviewDone,
  name?: string,
): void {
  const undoId = done.undo_id;
  if (!undoId) return say("Already reviewed");
  say(outcome(answer, done, name), {
    label: "Undo",
    run: () => void undo(planId, undoId),
  });
}

/**
 * Files a transaction where its push said it was, for the push's Confirm
 * button: there may be no screen open. Returns what says so on one.
 */
export async function confirmPushed(
  planId: string,
  id: string,
  categoryId: string,
): Promise<() => void> {
  const done = await apiRequest("post", "/plans/{plan_id}/review/categorise", {
    ...inPlan(planId),
    body: { transaction_ids: [id], category_id: categoryId },
    fetch: backgroundFetch,
  });
  void refreshTransactions(queryClient);
  const answer: Answer = { kind: "categorise", ids: [id], categoryId };
  return () => sayDone(planId, answer, done);
}

/**
 * After the user files a transaction outside Review: offers to file the same
 * Merchant's others that wait there, or in history when it's history too. Says
 * nothing when there are none.
 */
export function offerOthers(planId: string, tx: TransactionEdited): boolean {
  const others = tx.others_to_review ?? 0;
  if (others === 0) return false;
  const file = async () => {
    const answer: Answer = { kind: "others", id: tx.id };
    try {
      sayDone(planId, answer, await sendAnswer(planId, answer));
    } catch (error) {
      say(errorMessage(error));
    }
    void refreshTransactions(queryClient);
  };
  const name = tx.display_name || tx.narration;
  const where = tx.counts === false ? "in your history" : "to review";
  say(`${others} more from ${name} ${where}`, {
    label: others === 1 ? "File it too" : "File them too",
    run: () => void file(),
  });
  return true;
}

/** Tells a group or a card from the others, and from the next question about
 * the same transaction. */
export const groupKey = (group: ReviewGroup): string =>
  `${group.transactions[0]?.id}-${group.category?.id ?? "none"}`;
export const cardKey = (card: ReviewCard): string =>
  `${card.ask}-${card.transaction.id}`;

/** Confirms a transaction outside Review, where a snackbar says so. */
export function useConfirm() {
  const client = useQueryClient();
  const planId = usePlanId();
  const [confirming, setConfirming] = useState(false);
  const confirm = async (id: string, name: string): Promise<void> => {
    const answer: Answer = { kind: "confirm", ids: [id] };
    setConfirming(true);
    try {
      const done = await sendAnswer(planId, answer);
      sayDone(planId, answer, done, name);
      earnStreak(done.streak);
    } catch (error) {
      say(errorMessage(error));
    }
    setConfirming(false);
    void refreshTransactions(client);
  };
  return { confirm, confirming };
}
