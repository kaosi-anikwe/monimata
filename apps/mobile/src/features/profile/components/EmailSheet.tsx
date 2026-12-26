// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { StyleSheet } from "react-native";

import { ResendCode } from "@/features/onboarding/components/ResendCode";
import {
  emailProblem,
  INVALID_EMAIL,
  resetCodeMessage,
} from "@/features/onboarding/forms";
import { errorMessage, isApiError } from "@/lib/api/errors";
import {
  Button,
  KeyboardScrollView,
  Sheet,
  TextField,
  space,
  successFeedback,
} from "@/ui";

import { useChangeEmail, useVerifyNewEmail } from "../api/profile";
import { CODE_LENGTH, CodeField } from "./CodeField";

/** How long the button's tick shows before the sheet closes. */
const DONE_MS = 700;

type Props = { isPresented: boolean; onDismiss: () => void };

const TAKEN = "That email already has a MoniMata account.";

function sendMessage(error: unknown): string {
  if (isApiError(error) && error.kind === "conflict") return TAKEN;
  if (isApiError(error) && error.kind === "validation") return INVALID_EMAIL;
  return errorMessage(error);
}

/**
 * Moving to another email: the address, then the code sent to it. Nothing
 * changes before the code comes back. Give it a new `key` when it opens.
 */
export function EmailSheet({ isPresented, onDismiss }: Props) {
  const change = useChangeEmail();
  const verify = useVerifyNewEmail();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  /** Where the code went; null until it has. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  async function send(address: string): Promise<boolean> {
    setError(undefined);
    try {
      setSentTo((await change.mutateAsync(address)).email);
      return true;
    } catch (e) {
      setError(sendMessage(e));
      return false;
    }
  }

  function submitEmail() {
    const problem = emailProblem(email);
    if (problem) setError(problem);
    else if (!change.isPending) void send(email.trim());
  }

  async function check(value: string) {
    if (verify.isPending || done) return;
    setError(undefined);
    try {
      await verify.mutateAsync({ code: value });
    } catch (e) {
      setCode("");
      setError(
        isApiError(e) && e.kind === "conflict" ? TAKEN : resetCodeMessage(e),
      );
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
      title={sentTo ? "Check your email" : "Change your email"}
      subtitle={
        sentTo
          ? `We sent a 6-digit code to ${sentTo}.`
          : "We'll send a code to the new address, to check that it's yours."
      }
      footer={
        sentTo ? (
          <Button
            label="Change email"
            onPress={() => void check(code)}
            disabled={code.length < CODE_LENGTH}
            loading={verify.isPending}
            done={done}
            testID="email-verify"
          />
        ) : (
          <Button
            label="Send code"
            onPress={submitEmail}
            disabled={!email.trim()}
            loading={change.isPending}
            testID="email-send"
          />
        )
      }
      testID="email-sheet"
    >
      <KeyboardScrollView contentContainerStyle={styles.body}>
        {sentTo ? (
          <>
            <CodeField
              value={code}
              onChange={(value) => {
                setCode(value);
                setError(undefined);
              }}
              onComplete={(value) => void check(value)}
              editable={!verify.isPending && !done}
              error={error}
              testID="email-code"
            />
            <ResendCode send={() => send(sentTo)} />
          </>
        ) : (
          <TextField
            label="New email"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setError(undefined);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            autoFocus
            returnKeyType="send"
            onSubmitEditing={submitEmail}
            editable={!change.isPending}
            error={error}
            testID="email-new"
          />
        )}
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4], paddingBottom: space[2] },
});
