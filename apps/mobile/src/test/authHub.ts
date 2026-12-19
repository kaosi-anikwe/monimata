/**
 * A fake auth hub that behaves like the real one where the app depends on it:
 * one refresh token per user, rotated on every refresh, so a reused one is
 * rejected; and a logout that revokes the access token.
 */
import { delay, http, HttpResponse } from "msw";

import type { TokenPair, User } from "@/lib/auth/types";

import { AUTH_URL } from "./server";

export const PASSWORD = "correct-horse";

export const ada: User = {
  id: "user-ada",
  email: "ada@example.com",
  username: "ada",
  first_name: "Ada",
  last_name: "Obi",
  phone: null,
  role: "user",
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

export function createAuthHub(users: User[] = [ada, bayo]) {
  const sessions = new Map<string, TokenPair>();
  let issued = 0;
  const calls = { me: 0, refresh: 0, logout: [] as string[] };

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

  const notAuthenticated = () =>
    HttpResponse.json({ detail: "Not authenticated" }, { status: 401 });

  const handlers = [
    http.post(`${AUTH_URL}/auth/login`, async ({ request }) => {
      const body = (await request.json()) as {
        email: string;
        password: string;
      };
      const user = users.find((u) => u.email === body.email);
      if (!user || body.password !== PASSWORD) {
        return HttpResponse.json(
          { detail: "Incorrect email or password" },
          { status: 401 },
        );
      }
      return HttpResponse.json(issue(user.id));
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
