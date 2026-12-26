// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The account the user last added a transaction to: where the next one starts. */
import { useSession } from "@/lib/auth/session";
import { userStorage } from "@/lib/storage/storage";

const keyOf = (planId: string) => `transactions.lastAccount.${planId}`;

export function lastAccount(): string | null {
  const { userId, planId } = useSession.getState();
  if (!userId || !planId) return null;
  return userStorage(userId).getString(keyOf(planId)) ?? null;
}

export function rememberAccount(accountId: string): void {
  const { userId, planId } = useSession.getState();
  if (userId && planId) userStorage(userId).set(keyOf(planId), accountId);
}
