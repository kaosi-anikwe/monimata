// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCategoryLabels } from "@/features/plan";
import { usePlanAccounts } from "@/features/transactions/api/transactions";
import { Button, Text, space, type HeaderAction } from "@/ui";

import { ReportFilterSheet } from "../components/ReportFilterSheet";
import { EVERYTHING, describeScope, isNarrowed, type Scope } from "../scope";

/**
 * A report's filter: the button for its header, the line that says what it
 * keeps, and the sheet. It lasts until the user leaves.
 */
export function useReportFilter() {
  const categories = useCategoryLabels();
  const accounts = usePlanAccounts();
  const [scope, setScope] = useState<Scope>(EVERYTHING);
  // Each opening starts the sheet over, from the filter that's on.
  const [opened, setOpened] = useState(0);
  const [isUp, setUp] = useState(false);
  const narrowed = isNarrowed(scope);
  const accountNames = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );
  const action: HeaderAction = {
    icon: "filter",
    accessibilityLabel: narrowed ? "Filter, on" : "Filter",
    onPress: () => {
      setOpened(opened + 1);
      setUp(true);
    },
    testID: "report-filter-open",
  };
  return {
    scope,
    narrowed,
    action,
    line: narrowed ? (
      <View style={styles.filter}>
        <Text style={styles.scope} testID="report-scope">
          {describeScope(scope, categories, accountNames)}
        </Text>
        <Button
          label="Clear"
          size="xs"
          variant="secondary"
          onPress={() => setScope(EVERYTHING)}
          testID="report-clear"
        />
      </View>
    ) : null,
    sheet: (
      <ReportFilterSheet
        key={opened}
        isPresented={isUp}
        onDismiss={() => setUp(false)}
        scope={scope}
        onApply={setScope}
      />
    ),
  };
}

const styles = StyleSheet.create({
  filter: { flexDirection: "row", alignItems: "center", gap: space[3] },
  scope: { flex: 1 },
});
