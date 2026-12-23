import type { Account } from "@monimata/shared-types";
import { Wallet02 } from "@untitledui/icons/Wallet02";
import { StyleSheet, View } from "react-native";

import { BankLogo } from "@/features/accounts/components/BankLogo";
import { Amount, IconTile, ListRow, Sheet, space } from "@/ui";

/** Stands for the cash account a withdrawal makes when there isn't one. */
export const NEW_CASH = "new-cash";

type RowsProps = {
  accounts: readonly Account[];
  selected?: string | null;
  onPick: (accountId: string) => void;
  /** Offers "Cash" when the Plan has no cash account yet. */
  offerCash?: boolean;
};

/** Open accounts to choose from, each with what it holds. */
export function AccountRows({
  accounts,
  selected,
  onPick,
  offerCash = false,
}: RowsProps) {
  const hasCash = accounts.some((a) => a.account_type === "cash");
  return (
    <View style={styles.rows}>
      {accounts.map((account) => (
        <ListRow
          key={account.id}
          leading={
            <BankLogo
              logoUrl={account.logo_url}
              institution={account.institution}
              cash={account.account_type === "cash"}
            />
          }
          title={account.name}
          subtitle={
            account.institution === account.name
              ? undefined
              : account.institution
          }
          trailing={
            <Amount
              amount={account.balance}
              currency={account.currency}
              variant="bodyMedium"
              tone="secondary"
            />
          }
          accessory={account.id === selected ? "check" : undefined}
          onPress={() => onPick(account.id)}
          testID={`pick-account-${account.id}`}
        />
      ))}
      {offerCash && !hasCash ? (
        <ListRow
          leading={<IconTile icon={Wallet02} />}
          title="Withdrawn to cash"
          subtitle="Adds a cash account for it"
          accessory={selected === NEW_CASH ? "check" : undefined}
          onPress={() => onPick(NEW_CASH)}
          testID="pick-account-new-cash"
        />
      ) : null}
    </View>
  );
}

/** Choosing an account (Figma 127:39471). A tap chooses and closes. */
export function AccountPicker({
  isPresented,
  onDismiss,
  title,
  ...rows
}: RowsProps & {
  isPresented: boolean;
  onDismiss: () => void;
  title: string;
}) {
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={title}
      testID="account-picker"
    >
      <AccountRows
        {...rows}
        onPick={(id) => {
          rows.onPick(id);
          onDismiss();
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({ rows: { gap: space[1] } });
