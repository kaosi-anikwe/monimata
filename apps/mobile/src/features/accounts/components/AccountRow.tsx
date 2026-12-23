import type { Account } from "@monimata/shared-types";
import { StyleSheet, View } from "react-native";

import { Amount, ListRow, Text, radius, space, useTheme } from "@/ui";

import { accountLine, alertLine } from "../describe";
import { BankLogo } from "./BankLogo";

type Props = {
  account: Account;
  currency: string;
  /** Its segment's colour in the net worth bar, if it has one. */
  dot?: string;
  highlighted?: boolean;
  /** Only a quiet account is a problem: the screen asks to set alerts up. */
  quietOnly?: boolean;
  onPress: () => void;
};

/** An account in a list: logo, name, kind, and its balance. */
export function AccountRow({
  account,
  currency,
  dot,
  highlighted = false,
  quietOnly = false,
  onPress,
}: Props) {
  const { colors } = useTheme();
  // A problem with its alerts takes the second line.
  const alerts = alertLine(account);
  const problem =
    alerts?.problem && !(quietOnly && account.alerts?.state === "not_set_up")
      ? alerts.text
      : null;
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
      subtitle={
        problem ? (
          <Text variant="bodyMedium" tone="warning">
            {problem}
          </Text>
        ) : (
          accountLine(account)
        )
      }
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
