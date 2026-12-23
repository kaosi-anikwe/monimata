import { useIsFocused, useRouter } from "expo-router";

import { Fab, Snackbar, SnackbarSlot } from "@/ui";

import { hush, useTransactionNotice } from "../notice";
import { ReportSheet } from "./ReportSheet";

type Props = {
  /** Filled in on the add screen. */
  accountId?: string;
  categoryId?: string;
};

/**
 * The + button over a screen's corner, and above it what was just done, with
 * Undo. Render it last in the screen.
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

/** What was just added, changed or deleted, on whichever screen is in front. */
export function TransactionSnackbar({ aboveFab }: { aboveFab?: boolean }) {
  const notice = useTransactionNotice((state) => state.notice);
  const focused = useIsFocused();
  return (
    <>
      <SnackbarSlot aboveFab={aboveFab}>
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
      {focused ? <ReportSheet /> : null}
    </>
  );
}
