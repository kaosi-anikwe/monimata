// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { TextField } from "@/ui";

export const CODE_LENGTH = 6;

/** The 6-digit code from an email, which the keyboard can offer to fill in. */
export function CodeField({
  value,
  onChange,
  onComplete,
  editable,
  error,
  testID,
}: {
  value: string;
  onChange: (code: string) => void;
  /** The last digit went in, typed, pasted or filled in. */
  onComplete?: (code: string) => void;
  editable: boolean;
  error?: string;
  testID?: string;
}) {
  return (
    <TextField
      label="Code"
      value={value}
      onChangeText={(text) => {
        const digits = text.replace(/\D/g, "").slice(0, CODE_LENGTH);
        onChange(digits);
        if (digits.length === CODE_LENGTH && digits !== value) {
          onComplete?.(digits);
        }
      }}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={CODE_LENGTH}
      autoFocus
      editable={editable}
      error={error}
      testID={testID}
    />
  );
}
