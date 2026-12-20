/**
 * The auth hub's routes: sign-in (password, Google, Apple), sign-up, the
 * user's profile and password reset. Failures throw an `ApiError`.
 */
import { queryOptions } from "@tanstack/react-query";

import { authFetch } from "../api/client";
import { plainFetch, requestJson } from "../api/json";
import { authUrl, requireUrl } from "../config";
import type {
  AppleSignInRequest,
  ForgotPasswordRequest,
  GoogleSignInRequest,
  ResetPasswordRequest,
  ResetTokenResponse,
  SignInRequest,
  SignInResponse,
  SignUpRequest,
  UpdateProfileRequest,
  User,
  VerifyResetCodeRequest,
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

export function register(body: SignUpRequest): Promise<SignInResponse> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/register"),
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

/** Revokes the session on the hub. Takes the token because local sign-out has already cleared it. */
export function logout(accessToken: string): Promise<void> {
  return requestJson(plainFetch, {
    method: "POST",
    url: url("/auth/logout"),
    headers: { Authorization: `Bearer ${accessToken}` },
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

/** The signed-in user's profile. Auth-hub queries are keyed under `"auth"`. */
export const meQuery = queryOptions({
  queryKey: ["auth", "me"] as const,
  queryFn: getMe,
});
