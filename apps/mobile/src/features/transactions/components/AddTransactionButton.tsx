import { Plus } from "@untitledui/icons/Plus";
import { useIsFocused, useRouter } from "expo-router";

import { Fab, IconButton, Snackbar, SnackbarSlot } from "@/ui";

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
 * The same from a screen without the tab bar: a + in its header, with what
 * the screen is about filled in. Its screen renders `TransactionSnackbar`.
 */
export function AddTransactionAction({
  accountId,
  categoryId,
}: {
  accountId?: string;
  categoryId?: string;
}) {
  const router = useRouter();
  return (
    <IconButton
      icon={Plus}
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
