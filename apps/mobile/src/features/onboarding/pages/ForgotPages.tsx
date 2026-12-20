/**
 * Forgot password, in the Sign in style (Q52): email → 6-digit code → new
 * password, then signed in. The hub emails the code (`/auth/forgot-password`),
 * trades it for a reset token (`/auth/verify-reset-code`) and sets the
 * password (`/auth/reset-password`).
 */
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";

import { errorMessage, isApiError } from "@/lib/api/errors";
import {
  forgotPassword,
  resetPassword,
  verifyResetCode,
} from "@/lib/auth/gateway";
import { passwordIsValid } from "@/lib/auth/passwords";
import { signIn } from "@/lib/auth/session";
import { Button, space, TextField } from "@/ui";

import { AuthPage } from "../components/AuthPage";
import { FormMessage } from "../components/FormMessage";
import { PasswordRules } from "../components/PasswordRules";
import { PromptLink } from "../components/PromptLink";
import { emailProblem, resetCodeMessage } from "../forms";
import { Rise } from "../stage/enter";
import type { Frame } from "../stage/poses";
import { goBack, goTo, returnTo, setReset, useOnboarding } from "../store";

const CODE_LENGTH = 6;
/** Wait between "Resend code" taps (the hub allows 5 an hour). */
const RESEND_SECONDS = 30;

export function ForgotEmailPage({ frame }: { frame: Frame }) {
  const remembered = useOnboarding((state) => state.reset.email);
  const [email, setEmail] = useState(remembered);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    const issue = emailProblem(email);
    setEmailError(issue ?? undefined);
    setMessage(null);
    if (issue) return;
    setSending(true);
    try {
      const address = email.trim();
      await forgotPassword({ email: address });
      setReset({ email: address, token: null });
      goTo("forgotCode");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthPage
      frame={frame}
      title="Forgot password?"
      subtitle="Enter your email and we'll send you a 6-digit code."
      onBack={goBack}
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
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          editable={!sending}
        />
      </Rise>
      <Rise index={3} style={styles.action}>
        <Button
          label="Send code"
          loading={sending}
          onPress={() => void send()}
        />
        <FormMessage message={message} />
      </Rise>
    </AuthPage>
  );
}

export function ForgotCodePage({ frame }: { frame: Frame }) {
  const email = useOnboarding((state) => state.reset.email);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function check(value: string) {
    setMessage(null);
    setChecking(true);
    try {
      const { reset_token } = await verifyResetCode({ email, code: value });
      setReset({ token: reset_token });
      goTo("forgotPassword");
    } catch (error) {
      setMessage(resetCodeMessage(error));
      setCode("");
    } finally {
      setChecking(false);
    }
  }

  async function resend() {
    setMessage(null);
    setResending(true);
    try {
      await forgotPassword({ email });
      setWait(RESEND_SECONDS);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setResending(false);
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
          label="Continue"
          loading={checking}
          disabled={code.length < CODE_LENGTH}
          onPress={() => void check(code)}
        />
        <FormMessage message={message} />
      </Rise>
      <Rise index={4}>
        {wait > 0 ? (
          <PromptLink
            prompt="Didn't get it?"
            link={`Resend in 0:${String(wait).padStart(2, "0")}`}
            disabled
          />
        ) : (
          <PromptLink
            prompt="Didn't get it?"
            link={resending ? "Sending…" : "Resend code"}
            disabled={resending}
            onPress={() => void resend()}
          />
        )}
      </Rise>
    </AuthPage>
  );
}

export function ForgotPasswordPage({ frame }: { frame: Frame }) {
  const { email, token } = useOnboarding((state) => state.reset);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Changed, but signing in afterwards failed. */
  const [changed, setChanged] = useState(false);
  const valid = passwordIsValid(password);

  async function save() {
    if (!valid || !token) return;
    setMessage(null);
    setSaving(true);
    try {
      await resetPassword({ reset_token: token, new_password: password });
    } catch (error) {
      setSaving(false);
      if (isApiError(error) && error.kind === "validation") {
        // The token lasts 15 minutes and works once.
        setReset({ token: null });
        setMessage("This reset has expired. Ask for a new code.");
        return;
      }
      setMessage(errorMessage(error));
      return;
    }
    try {
      // Signed in: the root layout leaves onboarding.
      await signIn({ email, password });
    } catch (error) {
      // The password is changed; only signing in failed.
      setSaving(false);
      setChanged(true);
      setReset({ token: null });
      setMessage(`Your password is changed. ${errorMessage(error)}`);
    }
  }

  return (
    <AuthPage
      frame={frame}
      title="Set a new password"
      subtitle="You'll use it to sign in from now on."
      onBack={goBack}
    >
      <Rise index={2}>
        <TextField
          label="New password"
          secure
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setMessage(null);
          }}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
          autoFocus
          editable={!saving}
        />
      </Rise>
      <Rise index={3}>
        <PasswordRules password={password} />
      </Rise>
      <Rise index={4} style={styles.action}>
        {changed ? (
          <Button label="Go to Sign in" onPress={() => returnTo("signIn")} />
        ) : token ? (
          <Button
            label="Save and sign in"
            loading={saving}
            disabled={!valid}
            onPress={() => void save()}
          />
        ) : (
          <Button
            label="Get a new code"
            onPress={() => returnTo("forgotEmail")}
          />
        )}
        <FormMessage message={message} />
      </Rise>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  action: { marginTop: space[2] },
});
