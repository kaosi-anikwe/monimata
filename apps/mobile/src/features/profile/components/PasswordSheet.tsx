// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { StyleSheet } from "react-native";

import { PasswordRules } from "@/features/onboarding/components/PasswordRules";
import { ResendCode } from "@/features/onboarding/components/ResendCode";
import { resetCodeMessage } from "@/features/onboarding/forms";
import { errorMessage } from "@/lib/api/errors";
import { passwordIsValid } from "@/lib/auth/passwords";
import {
  Button,
  KeyboardScrollView,
  Sheet,
  Text,
  TextField,
  space,
  successFeedback,
} from "@/ui";

import { useChangePassword, useRequestPasswordCode } from "../api/profile";
import { CODE_LENGTH, CodeField } from "./CodeField";

/** How long the button's tick shows before the sheet closes. */
const DONE_MS = 700;

type Props = { isPresented: boolean; onDismiss: () => void; email: string };

/**
 * A new password, with a code sent to the user's email. It doesn't ask for
 * the old one, since someone who signs in with Google or Apple has none. Give
 * it a new `key` when it opens.
 */
export function PasswordSheet({ isPresented, onDismiss, email }: Props) {
  const request = useRequestPasswordCode();
  const change = useChangePassword();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const ready = code.length === CODE_LENGTH && passwordIsValid(password);
  const editable = !change.isPending && !done;

  async function send(): Promise<boolean> {
    setError(undefined);
    try {
      await request.mutateAsync();
      setSent(true);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  }

  async function save() {
    if (!ready || !editable) return;
    setError(undefined);
    try {
      await change.mutateAsync({ code, new_password: password });
    } catch (e) {
      setError(resetCodeMessage(e));
      return;
    }
    successFeedback();
    setDone(true);
    setTimeout(onDismiss, DONE_MS);
  }

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Set a new password"
      subtitle={
        sent
          ? `We sent a 6-digit code to ${email}.`
          : `We'll send a code to ${email} first. Any other phone you're signed in on will need the new password.`
      }
      footer={
        sent ? (
          <Button
            label="Save password"
            onPress={() => void save()}
            disabled={!ready}
            loading={change.isPending}
            done={done}
            testID="password-save"
          />
        ) : (
          <Button
            label="Send code"
            onPress={() => void send()}
            loading={request.isPending}
            testID="password-send"
          />
        )
      }
      testID="password-sheet"
    >
      {sent ? (
        <KeyboardScrollView contentContainerStyle={styles.body}>
          <CodeField
            value={code}
            onChange={(value) => {
              setCode(value);
              setError(undefined);
            }}
            editable={editable}
            error={error}
            testID="password-code"
          />
          <TextField
            label="New password"
            secure
            value={password}
            onChangeText={setPassword}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => void save()}
            editable={editable}
            testID="password-new"
          />
          <PasswordRules password={password} />
          <ResendCode send={send} />
        </KeyboardScrollView>
      ) : error ? (
        <Text tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4], paddingBottom: space[2] },
});
