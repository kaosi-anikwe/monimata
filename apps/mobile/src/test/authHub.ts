// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A fake auth hub that behaves like the real one where the app depends on it:
 * a refresh token replaced on every refresh, where the old one works until the
 * new one is used; a logout that ends the session by either of its tokens;
 * Google and Apple sign-in that link to an account with the same email or
 * create one; sign-up that creates the account only once the emailed code
 * comes back; password reset by emailed code; changing the name, email or
 * password of the account; and deleting it. It keeps one session per user, where the real one
 * keeps one per sign-in.
 *
 * It also serves the API's `/plans` for the signed-in user, since whether a
 * user has a plan decides where signing in lands.
 *
 * Subscriptions: access tokens are JWT-shaped (unsigned) and carry the
 * `acc` and `own` claims, as the real hub's do. Ada and Bayo are subscribed;
 * users made here start without access, as a new account does, until
 * `subscribe`, or until they accept an `invite` to a plan of someone who is.
 * The API's routes answer 402 without access, and `/subscription/refresh`
 * issues a token with the current claims, as after a purchase.
 *
 * Provider tokens are `google:<email>` and `apple:<email>`; anything else is
 * rejected as the real hub rejects a token it can't verify.
 */
import type { PlanSummary } from "@monimata/shared-types";
import { delay, http, HttpResponse } from "msw";

import type {
  ChangePasswordRequest,
  DeleteMeRequest,
  CodeRequest,
  SignUpRequest,
  Subscription,
  TokenPair,
  UpdateProfileRequest,
  User,
} from "@/lib/auth/types";

import { api, AUTH_URL, PLAN_ID } from "./server";

export const PASSWORD = "correct-horse";
/** The code every reset email carries. */
export const RESET_CODE = "424242";
/** The code every sign-up email carries. */
export const SIGN_UP_CODE = "135790";
/** The code emailed for a new email address, a new password, or to delete the account. */
export const CHANGE_CODE = "246802";

export const ada: User = {
  id: "user-ada",
  email: "ada@example.com",
  username: "ada",
  first_name: "Ada",
  last_name: "Obi",
  role: "user",
  email_verified: true,
  identity_verified: false,
  onboarded: true,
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

const DAY_MS = 24 * 60 * 60 * 1000;

/** An unsigned JWT with the given claims: enough for the app, which only reads them. */
export function fakeJwt(claims: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value))
      .replace(/=+$/, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${encode({ alg: "none" })}.${encode(claims)}.sig`;
}

function planFor(id: string, name = "My plan"): PlanSummary {
  return {
    id,
    name,
    currency: "NGN",
    role: "owner",
    member_count: 1,
    owner_name: "Ada Obi",
    is_locked: false,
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
  /** When each user's access ends (ms since the epoch); missing: none. */
  const access = new Map<string, number>(
    users.map((user) => [user.id, Date.now() + 30 * DAY_MS]),
  );
  /** Each invite's plan and who owns it, by its code; it works for anyone. */
  const invites = new Map<string, { plan: PlanSummary; ownerId: string }>();
  /** Whose plan each user has joined. */
  const joined = new Map<string, string>();
  /** Sign-ups waiting for their code, by email. */
  const pendingSignUps = new Map<string, SignUpRequest>();
  /** What each POST /plans asked for. */
  const createdPlans: { userId: string; body: unknown }[] = [];
  /** What each PATCH /plans/{plan_id} asked for. */
  const planUpdates: { planId: string; body: unknown }[] = [];
  /** Each user's session; `replaced` is the refresh token before this one. */
  const sessions = new Map<string, TokenPair & { replaced?: string }>();
  /** Reset codes emailed, by address; reset tokens issued for them. */
  const codes = new Map<string, string>();
  const resetTokens = new Map<string, string>();
  /** The address each user asked to move to, and who asked for a new password. */
  const newEmails = new Map<string, string>();
  const newPasswords = new Set<string>();
  /** Who asked to delete their account, and what each one who did said. */
  const leaving = new Set<string>();
  const left: { userId: string; reason: DeleteMeRequest["reason"] }[] = [];
  /** Where each user subscribed, when it isn't the Test Store. */
  const stores = new Map<string, string>();
  const periods = new Map<string, string>();
  const about = new Map<string, Partial<Subscription>>();
  let issued = 0;
  const calls = {
    me: 0,
    refresh: 0,
    logout: [] as string[],
    resetEmails: [] as string[],
    signUpEmails: [] as string[],
    changeCodes: [] as string[],
    subscriptionRefresh: 0,
  };

  /** When it ends, or 0 if it has. */
  function ownUntil(userId: string): number {
    const until = access.get(userId) ?? 0;
    return until > Date.now() ? until : 0;
  }

  /** The same, counting the subscription of whoever shares a plan with them. */
  function accessUntil(userId: string): number {
    return Math.max(ownUntil(userId), ownUntil(joined.get(userId) ?? ""));
  }

  function hasAccess(userId: string): boolean {
    return accessUntil(userId) > 0;
  }

  function accessToken(userId: string): string {
    issued += 1;
    return fakeJwt({
      sub: userId,
      n: issued,
      acc: Math.floor(accessUntil(userId) / 1000),
      own: Math.floor(ownUntil(userId) / 1000),
    });
  }

  function issue(userId: string): TokenPair {
    const pair = {
      access_token: accessToken(userId),
      refresh_token: `refresh-${userId}-${issued}`,
    };
    sessions.set(userId, pair);
    return pair;
  }

  function subscriptionOf(userId: string): Subscription {
    const until = access.get(userId);
    const active = ownUntil(userId) > 0;
    return {
      active,
      access_until: until ? new Date(until).toISOString() : null,
      product_id: until ? "monimata_yearly" : null,
      period_type: until ? (periods.get(userId) ?? "trial") : null,
      store: until ? (stores.get(userId) ?? "test_store") : null,
      will_renew: active,
      billing_issue: false,
      ...about.get(userId),
    };
  }

  const subscriptionRequired = () =>
    HttpResponse.json({ detail: "subscription_required" }, { status: 402 });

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

  const wrongCode = () =>
    HttpResponse.json({ detail: "Invalid or expired code" }, { status: 400 });

  function newUser(email: string, firstName?: string | null): User {
    const user: User = {
      ...ada,
      id: `user-${email}`,
      email,
      username: email.split("@")[0],
      first_name: firstName ?? null,
      last_name: null,
      onboarded: false,
    };
    users.push(user);
    plans.set(user.id, []);
    access.delete(user.id);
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
      if (!ownUntil(user.id)) return response.untyped(subscriptionRequired());
      const body = await request.json();
      createdPlans.push({ userId: user.id, body });
      const plan = planFor(`plan-${user.username}-${(issued += 1)}`);
      plans.set(user.id, [...(plans.get(user.id) ?? []), plan]);
      return response(201).json({
        ...plan,
        has_transactions: false,
        members: [
          {
            user_id: user.id,
            name: user.first_name ?? "Someone",
            role: "owner",
            joined_at: plan.created_at,
          },
        ],
      });
    }),

    api.get("/invites/{code}", ({ request, params, response }) => {
      const invite = invites.get(params.code);
      if (!invite)
        return response.untyped(
          HttpResponse.json({ detail: "Invite not found" }, { status: 404 }),
        );
      const user = userFor(request);
      const has = plans
        .get(user?.id ?? "")
        ?.some((plan) => plan.id === invite.plan.id);
      return response(200).json({
        plan_name: invite.plan.name,
        owner_name: invite.plan.owner_name,
        state: "open",
        plan_id: has ? invite.plan.id : null,
        accounts_in_both: [],
      });
    }),

    api.post("/invites/{code}/accept", ({ request, params, response }) => {
      const user = userFor(request);
      if (!user) return response.untyped(notAuthenticated());
      const { plan, ownerId } = invites.get(params.code)!;
      plans.set(user.id, [...(plans.get(user.id) ?? []), plan]);
      joined.set(user.id, ownerId);
      return response(200).json({ plan_id: plan.id });
    }),

    api.patch("/plans/{plan_id}", async ({ request, params, response }) => {
      const user = userFor(request);
      if (!user) return response.untyped(notAuthenticated());
      if (!hasAccess(user.id)) return response.untyped(subscriptionRequired());
      const plan = plans.get(user.id)?.find((p) => p.id === params.plan_id);
      if (!plan)
        return response.untyped(
          HttpResponse.json({ detail: "Plan not found" }, { status: 404 }),
        );
      const body = await request.json();
      planUpdates.push({ planId: plan.id, body });
      Object.assign(plan, body);
      return response(200).json({
        ...plan,
        has_transactions: false,
        members: [
          {
            user_id: user.id,
            name: user.first_name ?? "Someone",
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
        if ([pair.refresh_token, pair.replaced].includes(refresh_token)) {
          const next = issue(userId);
          sessions.set(userId, { ...next, replaced: refresh_token });
          return HttpResponse.json(next);
        }
      }
      return HttpResponse.json(
        { detail: "Invalid refresh token" },
        { status: 401 },
      );
    }),

    http.post(`${AUTH_URL}/subscription/refresh`, ({ request }) => {
      calls.subscriptionRefresh += 1;
      const user = userFor(request);
      if (!user) return notAuthenticated();
      const pair = sessions.get(user.id);
      if (pair) pair.access_token = accessToken(user.id);
      return HttpResponse.json({
        ...subscriptionOf(user.id),
        access_token: pair?.access_token,
      });
    }),

    http.get(`${AUTH_URL}/subscription`, ({ request }) => {
      const user = userFor(request);
      return user
        ? HttpResponse.json(subscriptionOf(user.id))
        : notAuthenticated();
    }),

    http.get(`${AUTH_URL}/auth/me`, ({ request }) => {
      calls.me += 1;
      const user = userFor(request);
      return user ? HttpResponse.json(user) : notAuthenticated();
    }),

    http.patch(`${AUTH_URL}/auth/me`, async ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      const body = (await request.json()) as UpdateProfileRequest;
      // An empty name clears it.
      const changed = {
        ...user,
        ...body,
        ...("last_name" in body && { last_name: body.last_name || null }),
      };
      users[users.indexOf(user)] = changed;
      return HttpResponse.json(changed);
    }),

    http.post(`${AUTH_URL}/auth/me/email`, async ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      const { email } = (await request.json()) as { email: string };
      if (users.some((u) => u.email === email)) {
        return HttpResponse.json(
          { detail: "Email already registered" },
          { status: 409 },
        );
      }
      newEmails.set(user.id, email);
      calls.changeCodes.push(email);
      return HttpResponse.json({ email, expires_in: 600 }, { status: 202 });
    }),

    http.post(`${AUTH_URL}/auth/me/email/verify`, async ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      const { code } = (await request.json()) as CodeRequest;
      const email = newEmails.get(user.id);
      if (!email || code !== CHANGE_CODE) return wrongCode();
      newEmails.delete(user.id);
      const changed = { ...user, email };
      users[users.indexOf(user)] = changed;
      return HttpResponse.json(changed);
    }),

    http.post(`${AUTH_URL}/auth/me/password/code`, ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      newPasswords.add(user.id);
      calls.changeCodes.push(user.email);
      return HttpResponse.json(
        { email: user.email, expires_in: 600 },
        { status: 202 },
      );
    }),

    http.post(`${AUTH_URL}/auth/me/password`, async ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      const body = (await request.json()) as ChangePasswordRequest;
      if (!newPasswords.has(user.id) || body.code !== CHANGE_CODE) {
        return wrongCode();
      }
      newPasswords.delete(user.id);
      passwords.set(user.id, body.new_password);
      return new HttpResponse(null, { status: 204 });
    }),

    http.post(`${AUTH_URL}/auth/me/delete/code`, ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      leaving.add(user.id);
      calls.changeCodes.push(user.email);
      return HttpResponse.json(
        { email: user.email, expires_in: 600 },
        { status: 202 },
      );
    }),

    http.post(`${AUTH_URL}/auth/me/delete`, async ({ request }) => {
      const user = userFor(request);
      if (!user) return notAuthenticated();
      const { code, reason } = (await request.json()) as DeleteMeRequest;
      if (!leaving.has(user.id) || code !== CHANGE_CODE) return wrongCode();
      left.push({ userId: user.id, reason });
      users.splice(users.indexOf(user), 1);
      plans.delete(user.id);
      access.delete(user.id);
      sessions.delete(user.id);
      return new HttpResponse(null, { status: 204 });
    }),

    http.post(`${AUTH_URL}/auth/logout`, async ({ request }) => {
      const token = bearer(request);
      const { refresh_token } = (await request.json()) as {
        refresh_token: string | null;
      };
      if (token) calls.logout.push(token);
      for (const [userId, pair] of sessions) {
        if (
          pair.access_token === token ||
          pair.refresh_token === refresh_token
        ) {
          sessions.delete(userId);
        }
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
    /** What the user signs in with. */
    passwordOf: (userId: string) => passwords.get(userId),
    /** The plans each user has (the API's, served here). */
    plans,
    /** Every account deleted, and the reason given for it. */
    left,
    /** The user pays through `store` ("play_store" or "app_store"). */
    soldBy(userId: string, store: string, period = "trial") {
      stores.set(userId, store);
      periods.set(userId, period);
    },
    /** A link to the plan of someone who pays, for `code`. */
    invite(code: string, owner: User, name: string): PlanSummary {
      const plan: PlanSummary = {
        ...planFor(`plan-shared-by-${owner.username}`),
        name,
        role: "member",
        member_count: 2,
        owner_name: owner.first_name ?? "",
      };
      invites.set(code, { plan, ownerId: owner.id });
      return plan;
    },
    /** The body of every POST /plans. */
    createdPlans,
    /** The body of every PATCH /plans/{plan_id}. */
    planUpdates,
    /** The current tokens of a user's session. */
    tokensOf: (userId: string) => sessions.get(userId),
    /** The access token stops working, as when it expires. */
    expireAccessToken(userId: string) {
      const pair = sessions.get(userId);
      if (pair) pair.access_token = `expired-${userId}`;
    },
    /**
     * The user starts a trial or subscription (as a store purchase would,
     * once RevenueCat tells the hub). Their current token keeps its old
     * claim until a refresh.
     */
    subscribe(userId: string, days = 30) {
      access.set(userId, Date.now() + days * DAY_MS);
    },
    /** Anything else about the user's subscription. */
    describe(userId: string, more: Partial<Subscription>) {
      about.set(userId, { ...about.get(userId), ...more });
    },
    /** The user's access has ended. */
    lapse(userId: string) {
      access.set(userId, Date.now() - 1000);
    },
    hasAccess,
    /** Ends the session on the hub: the refresh token is rejected as well. */
    endSession(userId: string) {
      sessions.delete(userId);
    },
  };
}
