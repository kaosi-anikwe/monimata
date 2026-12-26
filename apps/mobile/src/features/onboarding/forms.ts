// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Checks and messages shared by the sign-in, sign-up and reset forms. */
import { errorMessage, isApiError } from "@/lib/api/errors";

export const INVALID_EMAIL = "Enter a valid email, like ada@example.com.";

/** Enough to catch a typo; the hub has the final say. */
export function emailProblem(email: string): string | null {
  const value = email.trim();
  if (!value) return "Enter your email.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return INVALID_EMAIL;
  }
  return null;
}

/** Sign in with a password: the hub says only "Invalid credentials". */
export function signInMessage(error: unknown): string {
  if (isApiError(error) && error.kind === "unauthorized") {
    return "That email and password don't match. Try again or reset your password.";
  }
  return errorMessage(error);
}

/** Checking a reset code: the hub answers 400 for a wrong or expired code. */
export function resetCodeMessage(error: unknown): string {
  if (isApiError(error) && error.kind === "validation") {
    return "That code is wrong or has expired. Check the email or send a new code.";
  }
  return errorMessage(error);
}

/** Create account: the hub answers 409 when the email has an account. */
export function signUpMessage(error: unknown): string {
  if (isApiError(error) && error.kind === "conflict") {
    return "That email already has an account. Sign in instead.";
  }
  return errorMessage(error);
}

/** Checking a sign-up code: 400 for a wrong code, or one past its 10 minutes. */
export function signUpCodeMessage(error: unknown): string {
  if (isApiError(error) && error.kind === "validation") {
    return "That code is wrong or has expired. Check the email or send a new code.";
  }
  return errorMessage(error);
}
