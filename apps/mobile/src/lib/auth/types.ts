// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Request and response shapes of the auth hub (the private console gateway).
 * Written by hand rather than generated, so the hub's API surface stays out
 * of this public repository. Keep them in step with the hub's schemas.
 */

export type SignInRequest = { email: string; password: string };

/** The hub generates the username (the Bank Alert forwarding address). */
export type SignUpRequest = {
  email: string;
  /** Must pass `passwordRules` (./passwords.ts), as the hub checks the same. */
  password: string;
  first_name?: string | null;
  last_name?: string | null;
};

/** Sign-up waits for the 6-digit code the hub emailed to `email`. */
export type CodeSent = { email: string; expires_in: number };

/** The emailed code, which creates the account. */
export type VerifySignUpRequest = { email: string; code: string };

/** Returned in the body because the app sends `X-App-Platform`. */
export type TokenPair = { access_token: string; refresh_token: string };

/** What every sign-in route returns: tokens, and whether it made the account. */
export type SignInResponse = TokenPair & { new_user: boolean };

/** An ID token from the Google Sign-In SDK. */
export type GoogleSignInRequest = {
  id_token: string;
  first_name?: string | null;
  last_name?: string | null;
};

/**
 * An identity token from Sign in with Apple and the raw nonce whose SHA-256
 * was given to Apple. Apple gives the name only on the first sign-in.
 *
 * With the authorization code, the hub can end the sign-in at Apple when the
 * account is deleted. On the web, Apple wants the redirect again with it.
 */
export type AppleSignInRequest = {
  identity_token: string;
  nonce: string;
  authorization_code?: string | null;
  redirect_uri?: string;
  first_name?: string | null;
  last_name?: string | null;
};

export type User = {
  id: string;
  email: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  role: "user" | "admin";
  /** The user has shown they receive mail at `email`. */
  email_verified: boolean;
  identity_verified: boolean;
  onboarded: boolean;
  /** ISO 8601. */
  created_at: string;
};

export type UpdateProfileRequest = Partial<
  Pick<User, "first_name" | "last_name" | "onboarded">
>;

/** The code emailed for a change the user asked for. */
export type CodeRequest = { code: string };

export type ChangePasswordRequest = CodeRequest & {
  /** Must pass `passwordRules` (./passwords.ts). */
  new_password: string;
};

/** Why someone deletes their account. The hub only counts them. */
export type LeavingReason =
  | "not_using"
  | "hard_to_use"
  | "not_working"
  | "too_expensive"
  | "privacy"
  | "another_app"
  | "other";

export type DeleteMeRequest = CodeRequest & { reason: LeavingReason | null };

export type ForgotPasswordRequest = { email: string };
export type VerifyResetCodeRequest = { email: string; code: string };
export type ResetTokenResponse = { reset_token: string };
export type ResetPasswordRequest = {
  reset_token: string;
  /** Must pass `passwordRules` (./passwords.ts). */
  new_password: string;
};

/** The user's subscription as the hub last heard it from RevenueCat. */
export type Subscription = {
  active: boolean;
  /** When access ends, or ended (ISO); null if they never had any. */
  access_until: string | null;
  product_id: string | null;
  /** "trial", "intro" or "normal". */
  period_type: string | null;
  store: string | null;
  /** False once cancelled, or when a payment has failed: access still runs to
   * access_until. */
  will_renew: boolean;
  /** The store couldn't take the last payment, and is still trying. */
  billing_issue: boolean;
};

/** After a re-check: an access token whose `acc` claim matches it. */
export type SubscriptionRefresh = Subscription & { access_token: string };
