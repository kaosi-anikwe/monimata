/**
 * Request and response shapes of the auth hub (the private console gateway).
 * Written by hand rather than generated, so the hub's API surface stays out
 * of this public repository. Keep them in step with the hub's schemas.
 */

export type SignInRequest = { email: string; password: string };

export type SignUpRequest = {
  email: string;
  /** At least 8 characters. */
  password: string;
  username: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
};

/** Returned in the body because the app sends `X-App-Platform`. */
export type TokenPair = { access_token: string; refresh_token: string };

export type User = {
  id: string;
  email: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  role: "user" | "admin";
  identity_verified: boolean;
  onboarded: boolean;
  streak: number;
  /** ISO 8601. */
  created_at: string;
};

export type UpdateProfileRequest = Partial<
  Pick<User, "first_name" | "last_name" | "phone" | "email" | "onboarded">
>;

export type ForgotPasswordRequest = { email: string };
export type VerifyResetCodeRequest = { email: string; code: string };
export type ResetTokenResponse = { reset_token: string };
export type ResetPasswordRequest = {
  reset_token: string;
  /** At least 8 characters. */
  new_password: string;
};
