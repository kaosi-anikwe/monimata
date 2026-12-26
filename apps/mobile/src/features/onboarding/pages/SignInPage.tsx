// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Sign in (Figma 76:1968, "O14b — Sign in (new style)"). */
import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";

import { usePendingInvite } from "@/features/together/pending";
import { signIn } from "@/lib/auth/session";
import { Button, space, Text, TextField } from "@/ui";

import { AuthPage } from "../components/AuthPage";
import { FormMessage } from "../components/FormMessage";
import { PromptLink } from "../components/PromptLink";
import { ProviderButtons } from "../components/ProviderButtons";
import { confirmSuccess, holdingOnboarding } from "../confirm";
import { afterSignIn } from "../finish";
import { emailProblem, signInMessage } from "../forms";
import { Rise } from "../stage/enter";
import type { Frame } from "../stage/poses";
import { goBack, goTo, setReset, useOnboarding } from "../store";

export function SignInPage({ frame }: { frame: Frame }) {
  const remembered = useOnboarding((state) => state.reset.email);
  const invited = usePendingInvite((state) => state.code !== null);
  const [email, setEmail] = useState(remembered);
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function submit() {
    const emailIssue = emailProblem(email);
    const passwordIssue = password ? undefined : "Enter your password.";
    setEmailError(emailIssue ?? undefined);
    setPasswordError(passwordIssue);
    setMessage(null);
    if (emailIssue || passwordIssue) return;
    setSubmitting(true);
    let result;
    try {
      result = await holdingOnboarding(() =>
        signIn({ email: email.trim(), password }),
      );
    } catch (error) {
      setMessage(signInMessage(error));
      setSubmitting(false);
      return;
    }
    setDone(true);
    await confirmSuccess();
    // The app, the paywall, or the questionnaire (finish.ts).
    afterSignIn(result);
  }

  return (
    <AuthPage
      frame={frame}
      title="Welcome back"
      subtitle={
        invited
          ? "Then you can join the plan you were invited to."
          : "Sign in to see your plan."
      }
      onBack={goBack}
      footer={
        <Rise index={7}>
          <PromptLink
            prompt="New to MoniMata?"
            link="Create an account"
            onPress={() => goTo("intro")}
          />
        </Rise>
      }
    >
      <Rise index={2}>
        <TextField
          label="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setEmailError(undefined);
          }}
          error={emailError}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          returnKeyType="next"
          editable={!submitting}
        />
      </Rise>
      <Rise index={3}>
        <TextField
          label="Password"
          secure
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setPasswordError(undefined);
          }}
          error={passwordError}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          editable={!submitting}
        />
      </Rise>
      <Rise index={4} style={styles.forgotRow}>
        <Pressable
          accessibilityRole="link"
          hitSlop={space[3]}
          onPress={() => {
            setReset({ email: email.trim(), token: null });
            goTo("forgotEmail");
          }}
        >
          {({ pressed }) => (
            <Text variant="labelLarge" style={{ opacity: pressed ? 0.6 : 1 }}>
              Forgot password?
            </Text>
          )}
        </Pressable>
      </Rise>
      <Rise index={5} style={styles.submit}>
        <Button
          label="Sign in"
          loading={submitting}
          done={done}
          onPress={() => void submit()}
        />
        <FormMessage message={message} />
      </Rise>
      <Rise index={6}>
        <ProviderButtons
          disabled={submitting}
          onError={setMessage}
          onSignedIn={afterSignIn}
        />
      </Rise>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  forgotRow: { alignItems: "flex-end" },
  submit: { marginTop: space[2] },
});
