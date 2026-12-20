/**
 * A fake auth hub that behaves like the real one where the app depends on it:
 * one refresh token per user, rotated on every refresh, so a reused one is
 * rejected; a logout that revokes the access token; Google and Apple sign-in
 * that link to an account with the same email or create one; sign-up that
 * creates the account only once the emailed code comes back; and password
 * reset by emailed code.
 *
 * It also serves the API's `/plans` for the signed-in user, since whether a
 * user has a plan decides where signing in lands.
 *
 * Provider tokens are `google:<email>` and `apple:<email>`; anything else is
 * rejected as the real hub rejects a token it can't verify.
 */
import type { PlanSummary } from "@monimata/shared-types";
import { delay, http, HttpResponse } from "msw";

import type { SignUpRequest, TokenPair, User } from "@/lib/auth/types";

import { api, AUTH_URL, PLAN_ID } from "./server";

export const PASSWORD = "correct-horse";
/** The code every reset email carries. */
export const RESET_CODE = "424242";
/** The code every sign-up email carries. */
export const SIGN_UP_CODE = "135790";

export const ada: User = {
  id: "user-ada",
  email: "ada@example.com",
  username: "ada",
  first_name: "Ada",
  last_name: "Obi",
  phone: null,
  role: "user",
  email_verified: true,
  identity_verified: false,
  onboarded: true,
  streak: 3,
  created_at: "2026-11-02T09:00:00Z",
};

export const bayo: User = {
  ...ada,
  id: "user-bayo",
  email: "bayo@example.com",
  username: "bayo",
  first_name: "Bayo",
};

export type AuthHub = ReturnType<typeof createAuthHub>;

function planFor(id: string, name = "My plan"): PlanSummary {
  return {
    id,
    name,
    role: "owner",
    member_count: 1,
    created_at: "2026-11-02T09:00:00Z",
  };
}

export function createAuthHub(initialUsers: User[] = [ada, bayo]) {
  const users = [...initialUsers];
  const passwords = new Map(users.map((user) => [user.id, PASSWORD]));
  /** Each user's plans: Ada's is PLAN_ID; users made here start with none. */
  const plans = new Map<string, PlanSummary[]>(
    users.map((user) => [
      user.id,
      [planFor(user.id === ada.id ? PLAN_ID : `plan-${user.username}`)],
    ]),
  );
  /** Sign-ups waiting for their code, by email. */
  const pendingSignUps = new Map<string, SignUpRequest>();
  /** What each POST /plans asked for. */
  const createdPlans: { userId: string; body: unknown }[] = [];
  const sessions = new Map<string, TokenPair>();
  /** Reset codes emailed, by address; reset tokens issued for them. */
  const codes = new Map<string, string>();
  const resetTokens = new Map<string, string>();
  let issued = 0;
  const calls = {
    me: 0,
    refresh: 0,
    logout: [] as string[],
    resetEmails: [] as string[],
    signUpEmails: [] as string[],
  };

  function issue(userId: string): TokenPair {
    issued += 1;
    const pair = {
      access_token: `access-${userId}-${issued}`,
      refresh_token: `refresh-${userId}-${issued}`,
    };
    sessions.set(userId, pair);
    return pair;
  }

  function bearer(request: Request): string | null {
    return (
      request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? null
    );
  }

  /** The user a request's access token belongs to, if it's current. */
  function userFor(request: Request): User | null {
    const token = bearer(request);
    for (const [userId, pair] of sessions) {
      if (token && pair.access_token === token) {
        return users.find((user) => user.id === userId) ?? null;
      }
    }
    return null;
  }

  /** Links to the account with the token's email, or creates one. */
  function providerSignIn(
    provider: "google" | "apple",
    token: string,
    firstName?: string | null,
  ) {
    const email = token.startsWith(`${provider}:`)
      ? token.slice(provider.length + 1)
      : null;
    if (!email) {
      return HttpResponse.json(
        { detail: `Sign in with ${provider} failed, please try again` },
        { status: 401 },
      );
    }
    const existing = users.find((u) => u.email === email);
    const user = existing ?? newUser(email, firstName);
    return HttpResponse.json({ ...issue(user.id), new_user: !existing });
  }

  const notAuthenticated = () =>
    HttpResponse.json({ detail: "Not authenticated" }, { status: 401 });

  function newUser(email: string, firstName?: string | null): User {
    const user: User = {
      ...ada,
      id: `user-${email}`,
      email,
      username: email.split("@")[0],
      first_name: firstName ?? null,
      last_name: null,
      onboarded: false,
      streak: 0,
    };
    users.push(user);
    plans.set(user.id, []);
    return user;
  }

  const handlers = [
    http.post(`${AUTH_URL}/auth/register`, async ({ request }) => {
      const body = (await request.json()) as SignUpRequest;
      if (users.some((u) => u.email === body.email)) {
        return HttpResponse.json(
          { detail: "Email already registered" },
          { status: 409 },
        );
      }
      calls.signUpEmails.push(body.email);
      pendingSignUps.set(body.email, body);
      return HttpResponse.json(
        { email: body.email, expires_in: 600 },
        { status: 202 },
      );
    }),

    http.post(`${AUTH_URL}/auth/register/verify`, async ({ request }) => {
      const { email, code } = (await request.json()) as {
        email: string;
        code: string;
      };
      const pending = pendingSignUps.get(email);
      if (!pending || code !== SIGN_UP_CODE) {
        return HttpResponse.json(
          { detail: "Invalid or expired code" },
          { status: 400 },
        );
      }
      pendingSignUps.delete(email);
      const user = newUser(email, pending.first_name);
      passwords.set(user.id, pending.password);
      return HttpResponse.json(
        { ...issue(user.id), new_user: true },
        { status: 201 },
      );
    }),

    api.get("/plans", ({ request, response }) => {
      const user = userFor(request);
      if (!user) return response.untyped(notAuthenticated());
      return response(200).json(plans.get(user.id) ?? []);
    }),

    api.post("/plans", async ({ request, response }) => {
      const user = userFor(request);
      if (!user) return response.untyped(notAuthenticated());
      const body = await request.json();
      createdPlans.push({ userId: user.id, body });
      const plan = planFor(`plan-${user.username}-${(issued += 1)}`);
      plans.set(user.id, [...(plans.get(user.id) ?? []), plan]);
      return response(201).json({
        ...plan,
        members: [
          {
            user_id: user.id,
            username: user.username,
            role: "owner",
            joined_at: plan.created_at,
          },
        ],
      });
    }),

    http.post(`${AUTH_URL}/auth/login`, async ({ request }) => {
      const body = (await request.json()) as {
        email: string;
        password: string;
      };
      const user = users.find((u) => u.email === body.email);
      if (!user || body.password !== passwords.get(user.id)) {
        return HttpResponse.json(
          { detail: "Invalid credentials" },
          { status: 401 },
        );
      }
      return HttpResponse.json({ ...issue(user.id), new_user: false });
    }),

    http.post(`${AUTH_URL}/auth/google`, async ({ request }) => {
      const body = (await request.json()) as {
        id_token: string;
        first_name?: string | null;
      };
      return providerSignIn("google", body.id_token, body.first_name);
    }),

    http.post(`${AUTH_URL}/auth/apple`, async ({ request }) => {
      const body = (await request.json()) as {
        identity_token: string;
        nonce: string;
        first_name?: string | null;
      };
      return providerSignIn("apple", body.identity_token, body.first_name);
    }),

    http.post(`${AUTH_URL}/auth/forgot-password`, async ({ request }) => {
      const { email } = (await request.json()) as { email: string };
      calls.resetEmails.push(email);
      if (users.some((u) => u.email === email)) codes.set(email, RESET_CODE);
      return HttpResponse.json({
        detail: "If this email is registered, a reset code has been sent",
      });
    }),

    http.post(`${AUTH_URL}/auth/verify-reset-code`, async ({ request }) => {
      const { email, code } = (await request.json()) as {
        email: string;
        code: string;
      };
      if (!codes.has(email) || codes.get(email) !== code) {
        return HttpResponse.json(
          { detail: "Invalid or expired code" },
          { status: 400 },
        );
      }
      codes.delete(email);
      const token = `reset-${email}-${(issued += 1)}`;
      resetTokens.set(token, email);
      return HttpResponse.json({ reset_token: token });
    }),

    http.post(`${AUTH_URL}/auth/reset-password`, async ({ request }) => {
      const body = (await request.json()) as {
        reset_token: string;
        new_password: string;
      };
      const email = resetTokens.get(body.reset_token);
      const user = users.find((u) => u.email === email);
      if (!user) {
        return HttpResponse.json(
          { detail: "Invalid or expired reset token" },
          { status: 400 },
        );
      }
      resetTokens.delete(body.reset_token);
      passwords.set(user.id, body.new_password);
      sessions.delete(user.id);
      return new HttpResponse(null, { status: 204 });
    }),

    http.post(`${AUTH_URL}/auth/refresh`, async ({ request }) => {
      calls.refresh += 1;
      const { refresh_token } = (await request.json()) as {
        refresh_token: string;
      };
      // Long enough for concurrent requests to arrive while it's in flight.
      await delay(20);
      for (const [userId, pair] of sessions) {
        if (pair.refresh_token === refresh_token) {
          return HttpResponse.json(issue(userId));
        }
      }
      return HttpResponse.json(
        { detail: "Invalid refresh token" },
        { status: 401 },
      );
    }),

    http.get(`${AUTH_URL}/auth/me`, ({ request }) => {
      calls.me += 1;
      const user = userFor(request);
      return user ? HttpResponse.json(user) : notAuthenticated();
    }),

    http.post(`${AUTH_URL}/auth/logout`, ({ request }) => {
      const token = bearer(request);
      if (token) calls.logout.push(token);
      for (const pair of sessions.values()) {
        if (pair.access_token === token) pair.access_token = "revoked";
      }
      return new HttpResponse(null, { status: 204 });
    }),
  ];

  return {
    handlers,
    calls,
    userFor,
    notAuthenticated,
    /** Starts a session for the user, as a sign-in would. */
    issueTokens: issue,
    /** The plans each user has (the API's, served here). */
    plans,
    /** The body of every POST /plans. */
    createdPlans,
    /** The current tokens of a user's session. */
    tokensOf: (userId: string) => sessions.get(userId),
    /** The access token stops working, as when it expires. */
    expireAccessToken(userId: string) {
      const pair = sessions.get(userId);
      if (pair) pair.access_token = `expired-${userId}`;
    },
    /** Ends the session on the hub: the refresh token is rejected as well. */
    endSession(userId: string) {
      sessions.delete(userId);
    },
  };
}
