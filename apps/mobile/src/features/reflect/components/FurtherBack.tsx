// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { FilePlus02 } from "@untitledui/icons/FilePlus02";
import { ActivityIndicator, View } from "react-native";

import { useAccounts } from "@/features/accounts/api/accounts";
import {
  useStatementRead,
  useUploadStatement,
} from "@/features/accounts/api/statements";
import { addMonths, currentMonth, type Month } from "@/features/plan/month";
import { say } from "@/features/transactions/notice";
import { errorMessage } from "@/lib/api/errors";
import { ListItem, useTheme } from "@/ui";

/** This month and two before it make a report worth comparing. */
const ENOUGH = 3;

/**
 * Offers to read a bank statement while there are few months to show, and says
 * how it's going. The statement says which account it's for. `first` is the
 * earliest month there is, null when there's none.
 */
export function FurtherBack({ first }: { first: Month | null }) {
  const { colors } = useTheme();
  const accounts = useAccounts().data ?? [];
  const statement = useUploadStatement();
  const account =
    accounts.find((a) => a.id === statement.sentTo) ??
    accounts.find((a) => a.statement_reading) ??
    null;
  const result = useStatementRead(account, statement);
  const busy = statement.isSending || !!account?.statement_reading;

  const few = first === null || first > addMonths(currentMonth(), 1 - ENOUGH);
  const readable = accounts.some((a) => a.reads_statements && !a.closed_at);
  // It stays to say how the statement went, though there may be enough now.
  if (!(few && readable) && !busy && !result) return null;

  const read = result?.trigger_type === "statement_processed";
  const title = "See further back";
  const line = statement.isSending
    ? "Sending your statement…"
    : busy
      ? "Reading your statement…"
      : (result?.message ?? "Upload a bank statement");
  return (
    <View accessibilityLiveRegion="polite">
      <ListItem
        icon={result ? (read ? CheckCircle : AlertCircle) : FilePlus02}
        position="only"
        title={title}
        supporting={line}
        supportingLines={2}
        trailing={
          busy ? (
            <ActivityIndicator size="small" color={colors.text.secondary} />
          ) : undefined
        }
        accessibilityLabel={`${title}. ${line}`}
        onPress={
          busy
            ? undefined
            : () =>
                void statement
                  .pickAndSend()
                  .catch((error: unknown) => say(errorMessage(error)))
        }
        testID="further-back"
      />
    </View>
  );
}
