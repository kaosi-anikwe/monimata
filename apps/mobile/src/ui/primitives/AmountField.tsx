// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { groupDigits } from "@/lib/money/format";

import { TextField, type TextFieldProps } from "./TextField";

export type AmountFieldProps = Omit<
  TextFieldProps,
  "keyboardType" | "secure" | "value" | "onChangeText"
> & {
  /** As typed, with its commas; `parseAmount` reads it. */
  value: string;
  onChangeText: (text: string) => void;
};

/**
 * A field for an amount, with thousands separated as they're typed. What's in
 * it always shows, even while amounts are hidden: it's there to be changed.
 */
export function AmountField({ onChangeText, ...props }: AmountFieldProps) {
  return (
    <TextField
      {...props}
      keyboardType="decimal-pad"
      onChangeText={(text) => onChangeText(groupDigits(text))}
    />
  );
}
