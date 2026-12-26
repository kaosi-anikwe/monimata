// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { StyleSheet } from "react-native";

import { ResendCode } from "@/features/onboarding/components/ResendCode";
import { resetCodeMessage } from "@/features/onboarding/forms";
import { errorMessage } from "@/lib/api/errors";
import type { LeavingReason } from "@/lib/auth/types";
import { Button, KeyboardScrollView, Sheet, space } from "@/ui";

import { useDeleteMe, useRequestDeletionCode } from "../api/profile";
import { CODE_LENGTH, CodeField } from "./CodeField";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  email: string;
  reason: LeavingReason | null;
  onDeleted: () => void;
};

/**
 * The code that was emailed, and the button that deletes the account with it.
 * The last digit doesn't send it by itself, as other codes do: there's no
 * undo. Give it a new `key` when it opens.
 */
export function DeletionCodeSheet({
  isPresented,
  onDismiss,
  email,
  reason,
  onDeleted,
}: Props) {
  const request = useRequestDeletionCode();
  const remove = useDeleteMe();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const ready = code.length === CODE_LENGTH;

  async function resend(): Promise<boolean> {
    setError(undefined);
    try {
      await request.mutateAsync();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  }

  async function confirm() {
    if (!ready || remove.isPending) return;
    setError(undefined);
    try {
      await remove.mutateAsync({ code, reason });
    } catch (e) {
      setError(resetCodeMessage(e));
      return;
    }
    onDeleted();
  }

  return (
    <Sheet
      isPresented={isPresented}
      // Closing it doesn't stop a deletion that's on its way.
      onDismiss={remove.isPending ? () => {} : onDismiss}
      title="Delete your account?"
      subtitle={`We sent a 6-digit code to ${email}. This can't be undone.`}
      footer={
        <Button
          label="Delete account"
          variant="danger"
          onPress={() => void confirm()}
          disabled={!ready}
          loading={remove.isPending}
          testID="delete-account-confirm"
        />
      }
      testID="delete-account-sheet"
    >
      <KeyboardScrollView contentContainerStyle={styles.body}>
        <CodeField
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(undefined);
          }}
          editable={!remove.isPending}
          error={error}
          testID="delete-account-code"
        />
        <ResendCode send={resend} />
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4], paddingBottom: space[2] },
});
