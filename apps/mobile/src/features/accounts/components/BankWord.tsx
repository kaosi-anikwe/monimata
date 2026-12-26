// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";
import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { agoLabel } from "@/lib/time/day";
import {
  Amount,
  Button,
  Divider,
  Icon,
  ListRow,
  Text,
  motion,
  radius,
  space,
  useTheme,
} from "@/ui";

type BankWordProps = {
  account: Account;
  onUploadStatement: () => void;
  onReconcile: () => void;
};

/**
 * The balance the bank last stated. When MoniMata's differs, it says why that
 * usually is and offers the ways to put it right.
 */
export function BankWord({
  account,
  onUploadStatement,
  onReconcile,
}: BankWordProps) {
  const { colors } = useTheme();
  if (account.bank_balance == null || !account.bank_balance_at) return null;
  const fromStatement = account.bank_balance_from === "statement";
  if (!account.bank_difference) {
    return (
      <>
        <Divider />
        <ListRow
          title={
            fromStatement
              ? "Your last statement ended on"
              : `${account.institution} said`
          }
          subtitle={agoLabel(new Date(account.bank_balance_at))}
          trailing={
            <Amount
              amount={account.bank_balance}
              currency={account.currency}
              variant="bodyLarge"
            />
          }
        />
      </>
    );
  }

  const stated = (
    <Amount
      amount={account.bank_balance}
      currency={account.currency}
      variant="bodyMedium"
    />
  );
  // A statement brings in what alerts missed, so it's only worth asking for
  // when the last word came from an alert and MoniMata reads the bank's.
  const canUpload =
    !fromStatement && !!account.reads_statements && !account.closed_at;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      style={[styles.off, { backgroundColor: colors.status.warningTint }]}
      testID="account-off"
    >
      <View style={styles.message}>
        <Icon icon={AlertCircle} size="md" color={colors.text.warning} />
        {fromStatement ? (
          <Text variant="bodyMedium" style={styles.flex}>
            Your last statement ended on {stated}, and MoniMata had a different
            balance then.
          </Text>
        ) : (
          <Text variant="bodyMedium" style={styles.flex}>
            {account.institution} says {stated}.
            {canUpload
              ? " Some alerts haven’t arrived, and your next statement will add them."
              : " Some alerts haven’t arrived."}
          </Text>
        )}
      </View>
      <View style={styles.actions}>
        {canUpload ? (
          <Button
            label="Upload statement"
            size="sm"
            variant="secondary"
            onPress={onUploadStatement}
            disabled={account.statement_reading}
            testID="account-off-upload"
          />
        ) : null}
        <Button
          label="Reconcile"
          size="sm"
          variant="secondary"
          onPress={onReconcile}
          testID="account-off-reconcile"
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  off: { gap: space[3], padding: space[3], borderRadius: radius.md },
  message: { flexDirection: "row", gap: space[3] },
  flex: { flex: 1 },
  // At large text the buttons go one under the other.
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
