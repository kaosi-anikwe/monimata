import type { Account } from "@monimata/shared-types";
import { StyleSheet, View } from "react-native";

import { Amount, ListRow, radius, space, useTheme } from "@/ui";

import { accountLine } from "../describe";
import { BankLogo } from "./BankLogo";

type Props = {
  account: Account;
  currency: string;
  /** Its segment's colour in the net worth bar (Q183), if it has one. */
  dot?: string;
  highlighted?: boolean;
  onPress: () => void;
};

/** An account in a list: logo, name, kind, and its balance. */
export function AccountRow({
  account,
  currency,
  dot,
  highlighted = false,
  onPress,
}: Props) {
  const { colors } = useTheme();
  return (
    <ListRow
      leading={
        <BankLogo
          logoUrl={account.logo_url}
          institution={account.institution}
          cash={account.account_type === "cash"}
        />
      }
      title={account.name}
      subtitle={accountLine(account)}
      trailing={
        <View style={styles.trailing}>
          {dot ? (
            <View
              importantForAccessibility="no"
              style={[styles.dot, { backgroundColor: dot }]}
            />
          ) : null}
          <Amount
            amount={account.balance}
            currency={currency}
            variant="bodyLarge"
            tone={account.balance < 0 ? "danger" : "primary"}
          />
        </View>
      }
      onPress={onPress}
      style={
        highlighted && [
          styles.highlight,
          { backgroundColor: colors.background.subtle },
        ]
      }
      testID={`account-${account.id}`}
    />
  );
}

const styles = StyleSheet.create({
  trailing: { flexDirection: "row", alignItems: "center", gap: space[2] },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  highlight: { borderRadius: radius.md },
});
