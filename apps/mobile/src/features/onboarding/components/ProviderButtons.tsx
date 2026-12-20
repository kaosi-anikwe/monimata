/**
 * "OR", then "Continue with Google" and "Continue with Apple" (Q58: the
 * official marks on dark pills). Shown on Sign in, and on Create account in
 * the questionnaire flow.
 */
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage, isApiError } from "@/lib/api/errors";
import {
  appleSignInRequest,
  googleSignInRequest,
  ProviderFailedError,
  ProviderUnavailableError,
} from "@/lib/auth/providers";
import {
  signInWithApple,
  signInWithGoogle,
  type SignInResult,
} from "@/lib/auth/session";
import { Button, space, Text, useTheme } from "@/ui";

import { AppleMark, GoogleMark } from "./BrandMarks";

type Provider = "google" | "apple";

export function ProviderButtons({
  onSignedIn,
  onError,
  disabled,
}: {
  /** After the session starts; `newUser` when this sign-in created the account. */
  onSignedIn?: (result: SignInResult) => void;
  /** A message to show, or null to clear the last one. */
  onError: (message: string | null) => void;
  /** Another sign-in is running. */
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState<Provider | null>(null);

  async function run(provider: Provider) {
    onError(null);
    setBusy(provider);
    try {
      const result =
        provider === "google" ? await withGoogle() : await withApple();
      if (result) onSignedIn?.(result);
    } catch (error) {
      onError(providerErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  const inactive = disabled || busy !== null;
  return (
    <View style={styles.group}>
      <View style={styles.or} accessibilityElementsHidden>
        <View
          style={[styles.rule, { backgroundColor: colors.border.default }]}
        />
        <Text variant="caption" tone="secondary">
          OR
        </Text>
        <View
          style={[styles.rule, { backgroundColor: colors.border.default }]}
        />
      </View>
      <Button
        label="Continue with Google"
        size="provider"
        leading={<GoogleMark size={18} />}
        loading={busy === "google"}
        disabled={inactive && busy !== "google"}
        onPress={() => void run("google")}
      />
      <Button
        label="Continue with Apple"
        size="provider"
        leading={<AppleMark height={19.6} color={colors.action.onPrimary} />}
        loading={busy === "apple"}
        disabled={inactive && busy !== "apple"}
        onPress={() => void run("apple")}
      />
    </View>
  );
}

/** Each returns null when the user cancels. */
async function withGoogle(): Promise<SignInResult | null> {
  const request = await googleSignInRequest();
  return request ? signInWithGoogle(request) : null;
}

async function withApple(): Promise<SignInResult | null> {
  const request = await appleSignInRequest();
  return request ? signInWithApple(request) : null;
}

function providerErrorMessage(error: unknown): string {
  if (
    error instanceof ProviderUnavailableError ||
    error instanceof ProviderFailedError
  ) {
    return error.message;
  }
  if (isApiError(error)) return errorMessage(error);
  return "Couldn't sign you in. Try again.";
}

const styles = StyleSheet.create({
  group: { gap: space[3] },
  or: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    marginVertical: space[3],
  },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
});
