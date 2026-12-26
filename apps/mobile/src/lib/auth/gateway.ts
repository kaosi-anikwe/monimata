// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The auth hub's routes: sign-in (password, Google, Apple), sign-up (details,
 * then the emailed code), the user's profile and password reset. Failures
 * throw an `ApiError`.
 */
import { queryOptions } from "@tanstack/react-query";

import { authFetch, patientFetch } from "../api/client";
import { plainFetch, requestJson } from "../api/json";
import { authUrl, requireUrl } from "../config";
import type {
  AppleSignInRequest,
  ChangePasswordRequest,
  CodeRequest,
  CodeSent,
  DeleteMeRequest,
  ForgotPasswordRequest,
  GoogleSignInRequest,
  ResetPasswordRequest,
  ResetTokenResponse,
  SignInRequest,
  SignInResponse,
  SignUpRequest,
  Subscription,
  SubscriptionRefresh,
  UpdateProfileRequest,
  User,
  VerifyResetCodeRequest,
  VerifySignUpRequest,
} from "./types";

function url(path: string): string {
  return `${requireUrl(authUrl, "EXPO_PUBLIC_CONSOLE_URL")}${path}`;
}

export function login(body: SignInRequest): Promise<SignInResponse> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/login"),
    body,
  });
}

/** Checks the sign-up and emails a code; asking again sends a new one. */
export function register(body: SignUpRequest): Promise<CodeSent> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/register"),
    body,
  });
}

/** Creates the account from the emailed code. */
export function verifyRegistration(
  body: VerifySignUpRequest,
): Promise<SignInResponse> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/register/verify"),
    body,
  });
}

export function googleSignIn(
  body: GoogleSignInRequest,
): Promise<SignInResponse> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/google"),
    body,
  });
}

export function appleSignIn(body: AppleSignInRequest): Promise<SignInResponse> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/apple"),
    body,
  });
}

export function getMe(): Promise<User> {
  return requestJson(authFetch, { method: "GET", url: url("/auth/me") });
}

export function updateMe(body: UpdateProfileRequest): Promise<User> {
  return requestJson(authFetch, {
    method: "PATCH",
    url: url("/auth/me"),
    body,
  });
}

/** Emails a code to the address the user wants to move to. */
export function changeEmail(email: string): Promise<CodeSent> {
  return requestJson(authFetch, {
    method: "POST",
    url: url("/auth/me/email"),
    body: { email },
  });
}

/** Moves the account to the address the code went to. */
export function verifyNewEmail(body: CodeRequest): Promise<User> {
  return requestJson(authFetch, {
    method: "POST",
    url: url("/auth/me/email/verify"),
    body,
  });
}

/** Emails the user a code for a new password. */
export function requestPasswordCode(): Promise<CodeSent> {
  return requestJson(authFetch, {
    method: "POST",
    url: url("/auth/me/password/code"),
  });
}

/** Sets the password, and ends the user's sign-ins on other phones. */
export function changePassword(body: ChangePasswordRequest): Promise<void> {
  return requestJson(authFetch, {
    method: "POST",
    url: url("/auth/me/password"),
    body,
  });
}

/** Emails the user a code to delete their account with. */
export function requestDeletionCode(): Promise<CodeSent> {
  return requestJson(authFetch, {
    method: "POST",
    url: url("/auth/me/delete/code"),
  });
}

/** Deletes the account and everything in it, everywhere, at once. */
export function deleteMe(body: DeleteMeRequest): Promise<void> {
  return requestJson(patientFetch, {
    method: "POST",
    url: url("/auth/me/delete"),
    body,
  });
}

/**
 * Ends this phone's sign-in on the hub. Takes the tokens because local
 * sign-out has already cleared them; the refresh token still works when the
 * app was idle long enough for the access token to expire.
 */
export function logout(
  accessToken: string,
  refreshToken: string | null,
): Promise<void> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/logout"),
    headers: { Authorization: `Bearer ${accessToken}` },
    body: { refresh_token: refreshToken },
  });
}

export function forgotPassword(body: ForgotPasswordRequest): Promise<void> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/forgot-password"),
    body,
  });
}

export function verifyResetCode(
  body: VerifyResetCodeRequest,
): Promise<ResetTokenResponse> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/verify-reset-code"),
    body,
  });
}

export function resetPassword(body: ResetPasswordRequest): Promise<void> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/reset-password"),
    body,
  });
}

/**
 * The user's subscription as the hub last heard it: whether they've had a
 * trial or subscription before, and when it ended.
 */
export const subscriptionQuery = {
  queryKey: ["auth", "subscription"] as const,
  queryFn: (): Promise<Subscription> =>
    requestJson(authFetch, { method: "GET", url: url("/subscription") }),
  meta: { persist: false },
};

/**
 * Asks the hub to read the user's subscription from RevenueCat now (after a
 * purchase or restore, rather than waiting for RevenueCat's webhook).
 */
export function refreshSubscription(): Promise<SubscriptionRefresh> {
  return requestJson(authFetch, {
    method: "POST",
    url: url("/subscription/refresh"),
  });
}

/** The signed-in user's profile. Auth-hub queries are keyed under `"auth"`. */
export const meQuery = queryOptions({
  queryKey: ["auth", "me"] as const,
  queryFn: getMe,
});
