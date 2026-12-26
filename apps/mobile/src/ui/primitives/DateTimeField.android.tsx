// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Clock } from "@untitledui/icons/Clock";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useStacked } from "../hooks/useStacked";
import { space } from "../tokens";
import { DateField } from "./DateField.android";
import type { DateTimeFieldProps } from "./DateTimeField.types";
import { SelectField } from "./TextField";
import { TimeDialog } from "./TimeDialog.android";
import { formatTime } from "./TimeField.types";

export type { DateTimeFieldProps } from "./DateTimeField.types";

/** Android: each field opens Material's own dialog. */
export function DateTimeField({
  day,
  time,
  onChangeDay,
  onChangeTime,
  maximumDate,
  error,
  testID,
}: DateTimeFieldProps) {
  const stacked = useStacked();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.fields, stacked && styles.stacked]}>
      <View style={stacked ? undefined : styles.date}>
        <DateField
          label="Date"
          value={day}
          short
          onChange={(next) => next && onChangeDay(next)}
          maximumDate={maximumDate}
          testID={testID}
        />
      </View>
      <View style={stacked ? undefined : styles.time}>
        <SelectField
          label="Time"
          value={formatTime(time)}
          icon={Clock}
          error={error}
          onPress={() => setOpen(true)}
          testID={testID ? `${testID}-time` : undefined}
        />
      </View>
      {open ? (
        <TimeDialog
          value={time}
          onChange={onChangeTime}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { flexDirection: "row", gap: space[3] },
  stacked: { flexDirection: "column" },
  date: { flex: 5 },
  time: { flex: 4 },
});
