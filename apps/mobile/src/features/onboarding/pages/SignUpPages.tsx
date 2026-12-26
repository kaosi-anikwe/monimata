// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Create account (Figma 76:1849, "Save your plan") and the emailed code that
 * finishes it. The hub creates the account only once the code is
 * back; then the paywall starts the trial, and only then is the plan created
 * from the answers.
 */
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { passwordIsValid } from "@/lib/auth/passwords";
import {
  completeSignUp,
  requestSignUp,
  type SignInResult,
} from "@/lib/auth/session";
import { legalUrls } from "@/lib/config";
import { usePendingInvite } from "@/features/together/pending";
import { Button, space, Text, TextField } from "@/ui";

import { AuthPage } from "../components/AuthPage";
import { FormMessage } from "../components/FormMessage";
import { PasswordRules } from "../components/PasswordRules";
import { PromptLink } from "../components/PromptLink";
import { ResendCode } from "../components/ResendCode";
import { ProviderButtons } from "../components/ProviderButtons";
import { confirmSuccess, holdingOnboarding } from "../confirm";
import { afterSignIn } from "../finish";
import { emailProblem, signUpCodeMessage, signUpMessage } from "../forms";
import { ExistingAccountSheet } from "../sheets/ExistingAccountSheet";
import { Rise } from "../stage/enter";
import type { Frame } from "../stage/poses";
import {
  goBack,
  goTo,
  setAnswers,
  setReset,
  setSignUp,
  useOnboarding,
} from "../store";

const CODE_LENGTH = 6;

export function CreateAccountPage({ frame }: { frame: Frame }) {
  const firstName = useOnboarding((state) => state.answers.firstName);
  // Joining someone's plan skips the questionnaire, which asks their name. The
  // others in the plan know them by it.
  const invited = usePendingInvite((state) => state.code !== null);
  const remembered = useOnboarding((state) => state.signUp);
  const [email, setEmail] = useState(remembered.email);
  const [password, setPassword] = useState(remembered.password);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const valid =
    passwordIsValid(password) && (!invited || firstName.trim() !== "");
  // Google or Apple found an account that already exists.
  const [existing, setExisting] = useState<SignInResult | null>(null);

  function continueExisting() {
    if (!existing) return;
    setExisting(null);
    afterSignIn(existing);
  }

  async function submit() {
    const emailIssue = emailProblem(email);
    setEmailError(emailIssue ?? undefined);
    setMessage(null);
    if (emailIssue || !valid) return;
    setSubmitting(true);
    const details = { email: email.trim(), password };
    try {
      await requestSignUp({ ...details, first_name: firstName.trim() || null });
      setSignUp(details);
      goTo("verifyEmail");
    } catch (error) {
      setMessage(signUpMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPage
      frame={frame}
      title={invited ? "Create your account" : "Save your plan"}
      subtitle={
        invited
          ? "Then you can join the plan you were invited to."
          : "Create an account to keep your plan safe."
      }
      onBack={goBack}
      footer={
        <Rise index={8}>
          <PromptLink
            prompt="Already have an account?"
            link="Sign in"
            onPress={() => {
              setReset({ email: email.trim(), token: null });
              goTo("signIn");
            }}
          />
        </Rise>
      }
    >
      {invited ? (
        <Rise index={2}>
          <TextField
            label="First name"
            value={firstName}
            onChangeText={(value) => setAnswers({ firstName: value })}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
            editable={!submitting}
            testID="sign-up-first-name"
          />
        </Rise>
      ) : null}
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
            setMessage(null);
          }}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          editable={!submitting}
        />
      </Rise>
      <Rise index={4}>
        <PasswordRules password={password} />
      </Rise>
      <Rise index={5} style={styles.action}>
        <Button
          label="Create account"
          loading={submitting}
          disabled={!valid}
          onPress={() => void submit()}
        />
        <FormMessage message={message} />
      </Rise>
      <Rise index={6}>
        <ProviderButtons
          disabled={submitting}
          firstName={firstName || undefined}
          onError={setMessage}
          // An account that already exists says so before going on.
          onSignedIn={(result) => {
            if (result.newUser) afterSignIn(result);
            else setExisting(result);
          }}
        />
      </Rise>
      <Rise index={7}>
        <Text variant="bodySmall" tone="secondary" style={styles.terms}>
          By continuing you agree to the{" "}
          <Text
            variant="bodySmallEmphasized"
            accessibilityRole="link"
            onPress={() => void WebBrowser.openBrowserAsync(legalUrls.terms)}
          >
            Terms
          </Text>{" "}
          &{" "}
          <Text
            variant="bodySmallEmphasized"
            accessibilityRole="link"
            onPress={() => void WebBrowser.openBrowserAsync(legalUrls.privacy)}
          >
            Privacy Policy
          </Text>
          .
        </Text>
      </Rise>
      <ExistingAccountSheet
        email={existing?.email ?? ""}
        isPresented={existing !== null}
        onContinue={continueExisting}
      />
    </AuthPage>
  );
}

export function VerifyEmailPage({ frame }: { frame: Frame }) {
  const { email, password } = useOnboarding((state) => state.signUp);
  const firstName = useOnboarding((state) => state.answers.firstName);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [done, setDone] = useState(false);

  async function check(value: string) {
    setMessage(null);
    setChecking(true);
    let result;
    try {
      result = await holdingOnboarding(() =>
        completeSignUp({ email, code: value }),
      );
    } catch (error) {
      setMessage(signUpCodeMessage(error));
      setCode("");
      setChecking(false);
      return;
    }
    setDone(true);
    await confirmSuccess();
    // Signed up: the paywall is next.
    afterSignIn(result);
  }

  async function resend(): Promise<boolean> {
    setMessage(null);
    try {
      await requestSignUp({
        email,
        password,
        first_name: firstName.trim() || null,
      });
      return true;
    } catch (error) {
      setMessage(errorMessage(error));
      return false;
    }
  }

  return (
    <AuthPage
      frame={frame}
      title="Check your email"
      subtitle={`We sent a 6-digit code to ${email}.`}
      onBack={goBack}
    >
      <Rise index={2}>
        <TextField
          label="Code"
          value={code}
          onChangeText={(value) => {
            const digits = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
            setCode(digits);
            setMessage(null);
            // Pasted or autofilled codes go straight through.
            if (digits.length === CODE_LENGTH && !checking) void check(digits);
          }}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={CODE_LENGTH}
          autoFocus
          editable={!checking}
        />
      </Rise>
      <Rise index={3} style={styles.action}>
        <Button
          label="Create account"
          loading={checking}
          done={done}
          disabled={code.length < CODE_LENGTH}
          onPress={() => void check(code)}
        />
        <FormMessage message={message} />
      </Rise>
      <Rise index={4}>
        <ResendCode send={resend} />
      </Rise>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  action: { marginTop: space[2] },
  terms: { textAlign: "center" },
});
