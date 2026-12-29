// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useIsFocused, useRouter } from "expo-router";
import type { ComponentProps } from "react";
import { useWindowDimensions } from "react-native";

import { StreakEarned } from "@/features/streak";
import {
  Fab,
  Snackbar,
  SNACKBAR_ROOM,
  SnackbarSlot,
  useSnackbarBottom,
  type HeaderAction,
} from "@/ui";

import { hush, useTransactionNotice } from "../notice";
import { ReportSheet } from "./ReportSheet";

/**
 * A tab's way to add a transaction: the + button over its corner, and above
 * it what was just done, with Undo. Render it last in the screen. On iOS the
 * + is in the tab bar itself (the tabs' layout).
 */
export function AddTransactionButton() {
  const router = useRouter();
  return (
    <>
      <Fab
        accessibilityLabel="Add transaction"
        onPress={() => router.push("/add-transaction")}
        testID="add-transaction"
      />
      <TransactionSnackbar aboveFab />
    </>
  );
}

/**
 * The same from a screen without the tab bar: a + for its header, with what
 * the screen is about filled in. Its screen renders `TransactionSnackbar`.
 */
export function useAddTransactionAction({
  accountId,
  categoryId,
}: {
  accountId?: string;
  categoryId?: string;
}): HeaderAction {
  const router = useRouter();
  return {
    icon: "plus",
    accessibilityLabel: "Add transaction",
    onPress: () =>
      router.push({
        pathname: "/add-transaction",
        params: {
          ...(accountId ? { account: accountId } : {}),
          ...(categoryId ? { category: categoryId } : {}),
        },
      }),
    testID: "add-transaction",
  };
}

/**
 * What was just added, changed or deleted, on whichever screen is in front,
 * and above it the Streak, when that made today count.
 */
export function TransactionSnackbar(
  place: Pick<ComponentProps<typeof SnackbarSlot>, "aboveFab" | "above">,
) {
  const notice = useTransactionNotice((state) => state.notice);
  const focused = useIsFocused();
  const bottom = useSnackbarBottom(place);
  const { fontScale } = useWindowDimensions();
  return (
    <>
      <SnackbarSlot {...place}>
        {notice && focused ? (
          <Snackbar
            key={notice.key}
            message={notice.message}
            action={
              notice.action
                ? { label: notice.action.label, onPress: notice.action.run }
                : undefined
            }
            onHide={() => hush(notice.key)}
            duration={notice.action ? 6000 : undefined}
            testID="transaction-snackbar"
          />
        ) : null}
      </SnackbarSlot>
      {focused ? (
        <>
          <StreakEarned
            // Clear of the snackbar even before it's there, so it stays put.
            above={bottom + SNACKBAR_ROOM * Math.max(1, fontScale)}
          />
          <ReportSheet />
        </>
      ) : null}
    </>
  );
}
