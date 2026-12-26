// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Working through Review: each answer leaves the screen at once, and can be
 * taken back while it's open.
 */
import type {
  Review,
  ReviewCard,
  ReviewDone,
  ReviewGroup,
  Streak,
} from "@monimata/shared-types";
import { notifyManager, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";

import { keepStreak } from "@/features/streak";
import { refreshTransactions } from "@/features/transactions/api/transactions";
import { say } from "@/features/transactions/notice";
import { errorMessage, isApiError } from "@/lib/api/errors";

import {
  cardKey,
  groupKey,
  outcome,
  reviewQuery,
  sendAnswer,
  undoAnswer,
  usePlanId,
  type Answer,
  type Pile,
} from "./api/review";
import type { Side } from "./components/Deck";

/** Groups and cards that left the screen together, and where each was. */
type Taken = {
  groups: readonly { at: number; group: ReviewGroup }[];
  cards: readonly { at: number; card: ReviewCard }[];
};

function take(review: Review, keys: readonly string[]): Taken {
  return {
    groups: review.groups.flatMap((group, at) =>
      keys.includes(groupKey(group)) ? [{ at, group }] : [],
    ),
    cards: review.cards.flatMap((card, at) =>
      keys.includes(cardKey(card)) ? [{ at, card }] : [],
    ),
  };
}

function without(review: Review, keys: readonly string[]): Review {
  return {
    ...review,
    groups: review.groups.filter((g) => !keys.includes(groupKey(g))),
    cards: review.cards.filter((c) => !keys.includes(cardKey(c))),
  };
}

/** In place of whatever Review asks about the same transactions now. */
function putBack(review: Review, taken: Taken): Review {
  const ids = new Set(
    [
      ...taken.groups.flatMap(({ group }) => group.transactions),
      ...taken.cards.map(({ card }) => card.transaction),
    ].map((tx) => tx.id),
  );
  const groups = review.groups.filter(
    (g) => !g.transactions.some((tx) => ids.has(tx.id)),
  );
  const cards = review.cards.filter((c) => !ids.has(c.transaction.id));
  for (const { at, group } of taken.groups) groups.splice(at, 0, group);
  for (const { at, card } of taken.cards) cards.splice(at, 0, card);
  return { ...review, groups, cards };
}

/** One thing the user did in Review, which Undo takes back. */
type Step = {
  /** In the order they were done. */
  n: number;
  keys: readonly string[];
  taken: Taken;
  /** The way a card went, which is where it comes back from. */
  side: Side;
  /** What undoes the answer once it's through: null if it changed nothing.
   * Missing for one put off, which the API never hears of. */
  sent?: Promise<string | null>;
};

/** Something undone, which goes before the rest. */
export type Returned = { key: string; side: Side };

/**
 * What waits in Review as the user works through it. What they answer leaves
 * at once, and comes back if it didn't go through; what they put off stays out
 * until they ask for it. `undo` takes back the last of either, then the one
 * before, for as long as Review is open. Only what goes wrong is said: the
 * card leaving is the answer.
 */
export function useAnswers(review: Review, pile: Pile) {
  const client = useQueryClient();
  const planId = usePlanId();
  const { queryKey } = reviewQuery(planId, pile);
  const count = useRef(0);
  // Undo can be pressed again before the header has caught up with the last
  // press, so it reads the steps from here, not from its render.
  const latest = useRef<readonly Step[]>([]);
  const [steps, showSteps] = useState<readonly Step[]>([]);
  const setSteps = (update: (now: readonly Step[]) => readonly Step[]) => {
    latest.current = update(latest.current);
    showSteps(latest.current);
  };
  /** Those whose answer is on its way. */
  const [sending, setSending] = useState<readonly Step[]>([]);
  const [later, setLater] = useState<readonly string[]>([]);
  /** Undone here, and not in `review` yet. */
  const [back, setBack] = useState<readonly Taken[]>([]);
  const [returned, setReturned] = useState<readonly Returned[]>([]);
  // One undone can be answered again before the API has heard it was undone.
  const undoing = useRef<Promise<unknown>>(Promise.resolve());
  const [answered, setAnswered] = useState(false);
  const [earned, setEarned] = useState<Streak | null>(null);

  const all = back.reduce(putBack, review);
  const left = without(
    all,
    sending.flatMap((step) => step.keys),
  );

  const did = (step: Omit<Step, "n" | "taken">): Step => {
    count.current += 1;
    const next = { ...step, n: count.current, taken: take(all, step.keys) };
    setSteps((now) => [...now, next]);
    setReturned((now) => now.filter(({ key }) => !step.keys.includes(key)));
    return next;
  };
  const forget = (step: Step) =>
    setSteps((now) => now.filter(({ n }) => n !== step.n));
  // React Query tells the screen about new data a moment later. In the same
  // queue, this comes after it: any sooner and what was answered would show
  // again until then, or what was undone would go.
  const afterData = (update: () => void) => notifyManager.schedule(update);

  /** Answers the groups or cards with these keys. `name` is the one's. */
  const answer = (
    next: Answer,
    {
      keys,
      name,
      side = "right",
    }: { keys: readonly string[]; name?: string; side?: Side },
  ): void => {
    const run = async (): Promise<string | null> => {
      await undoing.current;
      let done: ReviewDone | null = null;
      try {
        done = await sendAnswer(planId, next);
        client.setQueryData(
          queryKey,
          (now: Review | undefined) => now && without(now, keys),
        );
        if (done.streak) keepStreak(client, done.streak);
        if (done.undo_id) announce(outcome(next, done, name));
        else say("Already reviewed");
      } catch (error) {
        say(errorMessage(error));
      }
      const { undo_id = null, streak = null } = done ?? {};
      afterData(() => {
        if (done) setAnswered(true);
        if (streak) setEarned(streak);
        setSending((now) => now.filter(({ n }) => n !== step.n));
        if (!undo_id) forget(step);
      });
      void refreshTransactions(client);
      return undo_id;
    };
    const step = did({ keys, side, sent: Promise.resolve().then(run) });
    setSending((now) => [...now, step]);
  };

  /** Leaves a card for later. */
  const putOff = (key: string): void => {
    did({ keys: [key], side: "left" });
    setLater((now) => [...now, key]);
  };

  /** Brings back what was put off. */
  const lookAgain = (): void => {
    setLater([]);
    setSteps((now) => now.filter((step) => step.sent));
  };

  const takeBack = async (step: Step): Promise<void> => {
    const undoId = await step.sent;
    if (undoId) {
      try {
        await undoAnswer(planId, undoId);
        client.setQueryData(
          queryKey,
          (now: Review | undefined) => now && putBack(now, step.taken),
        );
      } catch (error) {
        say(errorMessage(error));
        // Unless it can't be undone any more, it can be tried again.
        const gone =
          isApiError(error) && ["conflict", "notFound"].includes(error.kind);
        if (!gone) {
          setSteps((now) => [...now, step].sort((a, b) => a.n - b.n));
        }
      }
    }
    afterData(() => setBack((now) => now.filter((t) => t !== step.taken)));
    void refreshTransactions(client);
  };

  /** Takes back the last thing done. Returns what that brings back. */
  const undo = (): "groups" | "cards" | null => {
    const step = latest.current.at(-1);
    if (!step) return null;
    forget(step);
    setReturned((now) => [
      ...step.keys.map((key) => ({ key, side: step.side })),
      ...now,
    ]);
    if (step.sent) {
      setSending((now) => now.filter(({ n }) => n !== step.n));
      setBack((now) => [...now, step.taken]);
      const before = undoing.current;
      undoing.current = before.then(() => takeBack(step));
    } else {
      setLater((now) => now.filter((key) => !step.keys.includes(key)));
    }
    announce("Undone");
    return step.taken.groups.length > 0 ? "groups" : "cards";
  };

  return {
    /** Null when there's nothing to take back. */
    undo: steps.length > 0 ? undo : null,
    answer,
    putOff,
    lookAgain,
    /** What's left, those for later included. */
    groups: left.groups,
    cards: left.cards,
    later,
    returned,
    sending: sending.length > 0,
    /** Something was answered in this visit. */
    answered,
    /** The user's Streak, once an answer made today count. */
    earned,
  };
}

/** For screen readers, which can't see a card leave or come back. */
const announce = (words: string) =>
  AccessibilityInfo.announceForAccessibility(words);
