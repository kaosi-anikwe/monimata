import { useQueryClient } from "@tanstack/react-query";
import { useIsFocused, useRouter } from "expo-router";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { Fab, Snackbar, SnackbarSlot } from "@/ui";

import { refreshTransactions } from "../api/transactions";
import { hush, say, undoAdded, useTransactionNotice } from "../notice";

type Props = {
  /** Filled in on the add screen. */
  accountId?: string;
  categoryId?: string;
};

/**
 * The + button over a screen's corner, and above it what was just added or
 * deleted, with Undo. Render it last in the screen.
 */
export function AddTransactionButton({ accountId, categoryId }: Props) {
  const router = useRouter();
  return (
    <>
      <Fab
        accessibilityLabel="Add transaction"
        onPress={() =>
          router.push({
            pathname: "/add-transaction",
            params: {
              ...(accountId ? { account: accountId } : {}),
              ...(categoryId ? { category: categoryId } : {}),
            },
          })
        }
        testID="add-transaction"
      />
      <TransactionSnackbar aboveFab />
    </>
  );
}

/** What was just added or deleted, on whichever screen is in front. */
export function TransactionSnackbar({ aboveFab }: { aboveFab?: boolean }) {
  const queryClient = useQueryClient();
  const planId = useSession((state) => state.planId);
  const notice = useTransactionNotice((state) => state.notice);
  const focused = useIsFocused();
  const undo = async () => {
    if (!notice?.added || !planId) return;
    try {
      await undoAdded(planId, notice.added);
      say("Undone");
    } catch (error) {
      say(errorMessage(error));
    }
    void refreshTransactions(queryClient);
  };
  return (
    <SnackbarSlot aboveFab={aboveFab}>
      {notice && focused ? (
        <Snackbar
          key={notice.key}
          message={notice.message}
          action={
            notice.added
              ? { label: "Undo", onPress: () => void undo() }
              : undefined
          }
          onHide={() => hush(notice.key)}
          duration={notice.added ? 6000 : undefined}
          testID="transaction-snackbar"
        />
      ) : null}
    </SnackbarSlot>
  );
}
