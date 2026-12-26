// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReportRest, ReportRow } from "@monimata/shared-types";
import { HelpCircle } from "@untitledui/icons/HelpCircle";
import { Tag01 } from "@untitledui/icons/Tag01";
import { Users01 } from "@untitledui/icons/Users01";
import { StyleSheet, View } from "react-native";

import { useMoneyText } from "@/lib/money/useMoneyText";
import {
  Amount,
  LIST_GAP,
  ListItem,
  positionOf,
  type UntitledIcon,
} from "@/ui";

import { NO_CATEGORY } from "../scope";
import { percent } from "../slices";

export type Picked = {
  name: string;
  categoryId: string | null;
  merchant: string | null;
};

type Props = {
  rows: readonly ReportRow[];
  rest?: ReportRest | null;
  by: "category" | "merchant";
  /** Leads the ones without an emoji. */
  icon?: UntitledIcon;
  currency: string;
  onPick: (row: Picked) => void;
};

/** What a period's figure is made of, by category or merchant. */
export function ReportRows({
  rows,
  rest,
  by,
  icon = Tag01,
  currency,
  onPick,
}: Props) {
  const { spoken } = useMoneyText(currency);
  const count = rows.length + (rest ? 1 : 0);
  return (
    <View style={styles.rows}>
      {rows.map((row, i) => {
        const nameless = row.category_id === null && row.merchant === null;
        const name =
          row.name ?? (by === "merchant" ? "No description" : NO_CATEGORY);
        const line = `${percent(row.share)} · ${
          row.transactions === 1
            ? "1 transaction"
            : `${row.transactions} transactions`
        }`;
        return (
          <ListItem
            key={row.category_id ?? row.merchant ?? "none"}
            icon={row.emoji ?? (nameless ? HelpCircle : icon)}
            position={positionOf(i, count)}
            title={name}
            supporting={line}
            accessibilityLabel={`${name}, ${spoken(row.amount)}, ${line}`}
            trailing={<Amount amount={row.amount} currency={currency} />}
            // Transactions that don't say who they were with aren't one
            // merchant's, so there's nothing of theirs to open.
            onPress={
              by === "merchant" && nameless
                ? undefined
                : () =>
                    onPick({
                      name,
                      categoryId: row.category_id,
                      merchant: row.merchant,
                    })
            }
            testID={`report-${row.category_id ?? row.merchant ?? "none"}`}
          />
        );
      })}
      {rest ? (
        <ListItem
          icon={Users01}
          position={positionOf(count - 1, count)}
          title={`${rest.merchants} others`}
          supporting={percent(rest.share)}
          accessibilityLabel={`${rest.merchants} others, ${spoken(rest.amount)}, ${percent(rest.share)}`}
          trailing={<Amount amount={rest.amount} currency={currency} />}
          testID="report-rest"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ rows: { gap: LIST_GAP } });
