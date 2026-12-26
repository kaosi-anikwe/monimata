// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { ClockSnooze } from "@untitledui/icons/ClockSnooze";
import { CoinsStacked01 } from "@untitledui/icons/CoinsStacked01";
import { Expand06 } from "@untitledui/icons/Expand06";
import { Menu01 } from "@untitledui/icons/Menu01";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button, ChipGroup, Sheet, Text, space, type UntitledIcon } from "@/ui";

import { FILTER_VIEWS, type FilterView } from "../views";

const ICONS: Record<FilterView, UntitledIcon> = {
  all: Menu01,
  underfunded: AlertCircle,
  overfunded: Expand06,
  available: CoinsStacked01,
  snoozed: ClockSnooze,
};

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  /** The view on the Plan now; the sheet starts there. */
  view: FilterView;
  counts: Record<FilterView, number>;
  onApply: (view: FilterView) => void;
};

/**
 * Filter views (Figma 100:22721): pick which categories the Plan
 * lists, with how many each view holds. Give it a new `key` when it opens.
 */
export function FilterSheet({
  isPresented,
  onDismiss,
  view,
  counts,
  onApply,
}: Props) {
  const [picked, setPicked] = useState<FilterView>(view);
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Filter views"
      footer={
        <Button
          label="Apply filter"
          onPress={() => {
            onApply(picked);
            onDismiss();
          }}
          testID="filter-apply"
        />
      }
    >
      <View style={styles.body}>
        <ChipGroup
          accessibilityLabel="Filter views"
          appearance="fill"
          options={FILTER_VIEWS.map((v) => ({
            value: v.id,
            label: v.label,
            icon: ICONS[v.id],
            count: counts[v.id],
            testID: `filter-${v.id}`,
          }))}
          value={picked}
          onChange={setPicked}
        />
        <Text variant="bodySmall" tone="secondary" style={styles.note}>
          Views only change what you see. Your plan stays the same.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[6] },
  note: { textAlign: "center" },
});
