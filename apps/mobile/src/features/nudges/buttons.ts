// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What the buttons on a transaction's push do. Which buttons it has is the
 * API's choice (`transaction_push.py`); `lib/notifications/push` draws them.
 */
import type { Href } from "expo-router";
import { AppState } from "react-native";

import { confirmPushed } from "@/features/review/api/review";
import { say } from "@/features/transactions/notice";
import { errorMessage } from "@/lib/api/errors";
import {
  dismissPush,
  showPushAgain,
  type AnsweredPush,
  type PushButton,
} from "@/lib/notifications/push";

/**
 * The pushes whose Confirm is on its way or went through. Android can report
 * one press twice: to its background task, and to the app once it's open.
 */
const confirmed = new Set<string>();

/**
 * Confirm on Android: files the transaction where the push said. The snackbar says so
 * when the app is on screen; otherwise the push goes away, or comes back
 * saying what went wrong.
 */
export async function confirmFromPush(push: AnsweredPush): Promise<void> {
  const { plan_id, transaction_id, category_id } = push.data;
  if (!plan_id || !transaction_id || !category_id) return;
  if (confirmed.has(push.id)) return;
  confirmed.add(push.id);
  try {
    const sayDone = await confirmPushed(plan_id, transaction_id, category_id);
    if (isOnScreen()) sayDone();
    await dismissPush(push.id);
  } catch (error) {
    confirmed.delete(push.id);
    if (isOnScreen()) say(errorMessage(error));
    else await showPushAgain(push, `Not confirmed. ${errorMessage(error)}`);
  }
}

const isOnScreen = () => AppState.currentState === "active";

/**
 * The screen a button opens: the transaction, with its categories to choose
 * from for Change, or the Plan with Assign open. The moment lets a screen
 * already showing tell another press from the last.
 */
export function buttonDestination(
  button: Exclude<PushButton, "confirm">,
  transactionId: string,
): Href {
  const now = String(Date.now());
  switch (button) {
    case "assign":
      return { pathname: "/", params: { assign: now } };
    case "change":
      return {
        pathname: "/transaction/[id]",
        params: { id: transactionId, choose: now },
      };
  }
}
