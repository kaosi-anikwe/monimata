// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import {
  ada,
  bayo,
  createAuthHub,
  PASSWORD,
  RESET_CODE,
  SIGN_UP_CODE,
  type AuthHub,
} from "@/test/authHub";
import { store } from "@/test/purchases";
import { launchApp, phone, storeFile, wipePhone, type App } from "@/test/phone";
import {
  api,
  AUTH_URL,
  budgetFor,
  inPlan,
  PLAN_ID,
  server,
  startMswServer,
} from "@/test/server";

import type { User } from "../types";

startMswServer();

let hub: AuthHub;
let app: App;

beforeEach(() => {
  wipePhone();
  hub = createAuthHub();
  server.use(
    ...hub.handlers,
    api.get("/plans/{plan_id}/budget", ({ request, query, response }) =>
      hub.userFor(request)
        ? response(200).json(budgetFor(query.get("month") ?? "2026-12"))
        : response.untyped(hub.notAuthenticated()),
    ),
  );
  app = launchApp();
});

const ME = ["auth", "me"];
const budgetQuery = () =>
  app.client.apiQuery("/plans/{plan_id}/budget", {
    params: { ...inPlan, query: { month: "2026-12" } },
  });

async function signInAs(user: User) {
  await app.session.restoreSession();
  await app.session.signIn({ email: user.email, password: PASSWORD });
}

/** The phone ends the app in the background; the user opens it again. */
function reopen() {
  app.toBackground();
  app = launchApp();
}

const sessionState = () => app.session.useSession.getState();
const deviceFile = () => storeFile("device");

describe("signing in", () => {
  it("starts the session and caches the profile", async () => {
    await signInAs(ada);
    expect(sessionState()).toEqual({
      status: "signedIn",
      userId: ada.id,
      planId: PLAN_ID,
      accessUntil: expect.any(Number),
      ownAccessUntil: expect.any(Number),
      endedBecause: null,
    });
    expect(app.queryClient.getQueryData(ME)).toEqual(ada);
    expect(await app.tokens.getRefreshToken()).toBe(
      hub.tokensOf(ada.id)?.refresh_token,
    );
    expect(deviceFile()?.get("session.userId")).toBe(ada.id);
  });

  it("fails with the hub's message and keeps nothing", async () => {
    await app.session.restoreSession();
    await expect(
      app.session.signIn({ email: ada.email, password: "wrong" }),
    ).rejects.toMatchObject({
      kind: "unauthorized",
      message: "Invalid credentials",
    });
    expect(sessionState().status).toBe("signedOut");
    expect(await app.tokens.getRefreshToken()).toBeNull();
  });

  it("starts the user's store empty", async () => {
    phone.files.set(`user.${ada.id}`, new Map([["query-cache", "stale"]]));
    await signInAs(ada);
    expect(storeFile(`user.${ada.id}`)?.get("query-cache")).not.toBe("stale");
  });

  it("erases another user's data from the phone", async () => {
    await signInAs(ada);
    await app.queryClient.fetchQuery(budgetQuery());
    app.toBackground();
    expect(storeFile(`user.${ada.id}`)?.has("query-cache")).toBe(true);

    await app.session.signIn({ email: bayo.email, password: PASSWORD });
    expect(storeFile(`user.${ada.id}`)?.size ?? 0).toBe(0);
    expect(
      app.queryClient.getQueryData(budgetQuery().queryKey),
    ).toBeUndefined();
    expect(app.queryClient.getQueryData(ME)).toEqual(bayo);
    expect(sessionState().userId).toBe(bayo.id);
  });
});

describe("signing in with Google or Apple", () => {
  it("signs in to the account with the same email", async () => {
    await app.session.restoreSession();
    const result = await app.session.signInWithGoogle({
      id_token: `google:${ada.email}`,
    });
    expect(result).toEqual({ newUser: false, email: ada.email });
    expect(sessionState().userId).toBe(ada.id);
  });

  it("says when the sign-in created the account", async () => {
    await app.session.restoreSession();
    const result = await app.session.signInWithApple({
      identity_token: "apple:chidi@example.com",
      nonce: "a-long-enough-random-nonce",
      first_name: "Chidi",
    });
    expect(result).toEqual({ newUser: true, email: "chidi@example.com" });
    expect(app.queryClient.getQueryData(ME)).toMatchObject({
      email: "chidi@example.com",
      first_name: "Chidi",
    });
    // No plan yet: onboarding goes on to make one.
    expect(sessionState()).toMatchObject({ status: "signedIn", planId: null });
  });

  it("keeps nothing when the hub rejects the token", async () => {
    await app.session.restoreSession();
    await expect(
      app.session.signInWithGoogle({ id_token: "forged" }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
    expect(sessionState().status).toBe("signedOut");
    expect(await app.tokens.getRefreshToken()).toBeNull();
  });
});

describe("signing up", () => {
  const details = {
    email: "ngozi@example.com",
    password: "Naira-2026!", // ggignore
    first_name: "Ngozi",
  };

  it("creates the account only when the emailed code comes back", async () => {
    await app.session.restoreSession();
    await expect(app.session.requestSignUp(details)).resolves.toEqual({
      email: details.email,
      expires_in: 600,
    });
    expect(hub.calls.signUpEmails).toEqual([details.email]);
    expect(sessionState().status).toBe("signedOut");

    await expect(
      app.session.completeSignUp({ email: details.email, code: "000000" }),
    ).rejects.toMatchObject({ kind: "validation" });
    const result = await app.session.completeSignUp({
      email: details.email,
      code: SIGN_UP_CODE,
    });

    expect(result).toEqual({ newUser: true, email: "ngozi@example.com" });
    expect(sessionState()).toMatchObject({ status: "signedIn", planId: null });
    expect(app.queryClient.getQueryData(ME)).toMatchObject({
      first_name: "Ngozi",
    });
  });

  it("refuses an email that already has an account", async () => {
    await app.session.restoreSession();
    await expect(
      app.session.requestSignUp({ ...details, email: ada.email }),
    ).rejects.toMatchObject({ kind: "conflict" });
  });
});

describe("the current plan", () => {
  it("is the plan onboarding made, and survives reopening", async () => {
    await app.session.restoreSession();
    await app.session.signInWithGoogle({ id_token: "google:femi@example.com" });
    app.session.choosePlan("plan-new");
    expect(sessionState().planId).toBe("plan-new");

    reopen();
    await app.session.restoreSession();
    expect(sessionState().planId).toBe("plan-new");
  });

  it("is left for onboarding to find when the phone doesn't know it", async () => {
    await signInAs(ada);
    app.storage.userStorage(ada.id).remove("session.planId");

    reopen();
    await app.session.restoreSession();
    // Onboarding looks for it (features/onboarding/finish.ts), unless the
    // user is on "Your plan is ready", which opens it itself.
    expect(sessionState()).toMatchObject({ status: "signedIn", planId: null });
    expect(await app.session.findPlan()).toBe(PLAN_ID);
  });

  it("gives way to another when it's deleted, with what was saved of it", async () => {
    await signInAs(ada);
    await app.queryClient.fetchQuery(budgetQuery());
    const [mine] = hub.plans.get(ada.id)!;
    hub.plans.set(ada.id, [{ ...mine!, id: "plan-2" }]);

    await app.session.leavePlan(PLAN_ID);
    expect(sessionState().planId).toBe("plan-2");
    expect(
      app.queryClient.getQueryData(budgetQuery().queryKey),
    ).toBeUndefined();
    // The user's own profile isn't the plan's.
    expect(app.queryClient.getQueryData(ME)).toBeTruthy();

    reopen();
    await app.session.restoreSession();
    expect(sessionState().planId).toBe("plan-2");
  });

  it("is none when the only one is deleted, for onboarding to make", async () => {
    await signInAs(ada);
    hub.plans.set(ada.id, []);
    await app.session.leavePlan(PLAN_ID);
    expect(sessionState()).toMatchObject({ status: "signedIn", planId: null });

    reopen();
    await app.session.restoreSession();
    expect(sessionState()).toMatchObject({ status: "signedIn", planId: null });
  });
});

describe("resetting a password", () => {
  it("trades the emailed code for a new password that signs in", async () => {
    const { gateway } = app;
    await app.session.restoreSession();
    await gateway.forgotPassword({ email: ada.email });
    await expect(
      gateway.verifyResetCode({ email: ada.email, code: "000000" }),
    ).rejects.toMatchObject({ kind: "validation" });
    const { reset_token } = await gateway.verifyResetCode({
      email: ada.email,
      code: RESET_CODE,
    });
    await gateway.resetPassword({ reset_token, new_password: "N3w-pass!" }); // ggignore

    await expect(
      app.session.signIn({ email: ada.email, password: PASSWORD }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
    await app.session.signIn({ email: ada.email, password: "N3w-pass!" }); // ggignore
    expect(sessionState().userId).toBe(ada.id);
  });
});

describe("opening the app", () => {
  it("opens signed out on a new phone", async () => {
    await app.session.restoreSession();
    expect(sessionState().status).toBe("signedOut");
  });

  it("opens signed in from the cache at once, even offline", async () => {
    await signInAs(ada);
    await app.queryClient.fetchQuery(budgetQuery());

    reopen();
    app.onlineManager.setOnline(false);
    server.use(http.all("*", () => HttpResponse.error()));
    await app.session.restoreSession();

    expect(sessionState()).toMatchObject({
      status: "signedIn",
      userId: ada.id,
    });
    expect(app.queryClient.getQueryData(ME)).toEqual(ada);
    expect(app.queryClient.getQueryData(budgetQuery().queryKey)).toEqual(
      budgetFor("2026-12"),
    );
  });

  it("checks the session with the hub in the background", async () => {
    await signInAs(ada);
    reopen();
    await app.session.restoreSession();
    await waitFor(() => expect(hub.calls.me).toBe(2));
    expect(sessionState().status).toBe("signedIn");
  });

  it("signs out when the hub has ended the session", async () => {
    await signInAs(ada);
    await app.queryClient.fetchQuery(budgetQuery());
    hub.endSession(ada.id);

    reopen();
    await app.session.restoreSession();
    await waitFor(() => expect(sessionState().status).toBe("signedOut"));

    expect(sessionState().endedBecause).toBe("expired");
    expect(storeFile(`user.${ada.id}`)?.size ?? 0).toBe(0);
    expect(
      app.queryClient.getQueryData(budgetQuery().queryKey),
    ).toBeUndefined();
    expect(await app.tokens.getRefreshToken()).toBeNull();
    // The hub has already ended it.
    expect(hub.calls.logout).toEqual([]);
  });

  it("stays signed in when the hub can't be reached", async () => {
    await signInAs(ada);
    hub.expireAccessToken(ada.id);
    server.use(
      http.post(`${AUTH_URL}/auth/refresh`, () => HttpResponse.error()),
    );

    await expect(
      app.client.apiRequest("get", "/plans/{plan_id}/budget", {
        params: inPlan,
      }),
    ).rejects.toMatchObject({ kind: "unreachable" });
    expect(sessionState().status).toBe("signedIn");
    expect(await app.tokens.getRefreshToken()).not.toBeNull();
  });

  it("stays signed in when the hub's answer to a refresh is lost", async () => {
    await signInAs(ada);
    hub.expireAccessToken(ada.id);
    const read = () =>
      app.client.apiRequest("get", "/plans/{plan_id}/budget", {
        params: inPlan,
      });
    server.use(
      http.post(
        `${AUTH_URL}/auth/refresh`,
        async ({ request }) => {
          // The hub has replaced the token; the phone never hears of it.
          await fetch(`${AUTH_URL}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: await request.text(),
          });
          return HttpResponse.error();
        },
        { once: true },
      ),
    );
    await expect(read()).rejects.toMatchObject({ kind: "unreachable" });

    await read();
    expect(sessionState().status).toBe("signedIn");
  });

  it("drops a cache saved by another app version", async () => {
    await signInAs(ada);
    await app.queryClient.fetchQuery(budgetQuery());
    app.toBackground();
    const file = storeFile(`user.${ada.id}`);
    const saved = JSON.parse(file?.get("query-cache") as string);
    file?.set("query-cache", JSON.stringify({ ...saved, buster: "0.8.0" }));

    reopen();
    app.onlineManager.setOnline(false);
    await app.session.restoreSession();
    expect(sessionState().status).toBe("signedIn");
    expect(
      app.queryClient.getQueryData(budgetQuery().queryKey),
    ).toBeUndefined();
  });
});

describe("access", () => {
  const signUpAs = async (email: string) => {
    await app.session.restoreSession();
    await app.session.requestSignUp({ email, password: PASSWORD });
    await app.session.completeSignUp({ email, code: SIGN_UP_CODE });
  };

  it("comes from the access token, and RevenueCat learns who signed in", async () => {
    await signInAs(ada);
    expect(app.session.hasAccess()).toBe(true);
    expect(sessionState().accessUntil).toBeGreaterThan(Date.now());
    await waitFor(() => expect(store().userId).toBe(ada.id));
  });

  it("is missing for a new account, which has no plan", async () => {
    await signUpAs("ngozi@example.com");
    expect(app.session.hasAccess()).toBe(false);
    expect(sessionState()).toMatchObject({ status: "signedIn", planId: null });
  });

  it("starts once the hub hears of the purchase", async () => {
    await signUpAs("ngozi@example.com");
    const userId = sessionState().userId!;
    hub.subscribe(userId);

    expect(await app.session.recheckAccess()).toBe(true);
    expect(app.session.hasAccess()).toBe(true);

    reopen();
    await app.session.restoreSession();
    expect(app.session.hasAccess()).toBe(true);
  });

  it("comes with a plan someone shares, and isn't their own", async () => {
    const { id } = hub.invite("abc", ada, "Home");
    await signUpAs("ngozi@example.com");
    expect(app.session.hasAccess()).toBe(false);
    await app.client.apiRequest("post", "/invites/{code}/accept", {
      params: { path: { code: "abc" } },
    });

    await app.session.joinedPlan();

    expect(app.session.hasAccess()).toBe(true);
    expect(app.session.hasOwnAccess()).toBe(false);
    // The hub is only asked for a token: there's no purchase to look for.
    expect(hub.calls.subscriptionRefresh).toBe(0);
    app.session.choosePlan(id);

    // Out of it, the access goes too.
    hub.lapse(ada.id);
    hub.plans.set(sessionState().userId!, []);
    await app.session.leavePlan(id);
    expect(sessionState().planId).toBeNull();
    expect(app.session.hasAccess()).toBe(false);
  });

  it("opens a plan that isn't locked", async () => {
    const [plan] = hub.plans.get(ada.id)!;
    hub.plans.set(ada.id, [
      { ...plan!, id: "locked", is_locked: true },
      { ...plan!, id: "open" },
    ]);
    await signInAs(ada);
    expect(sessionState().planId).toBe("open");
  });

  it("ended: signing in still finds their plan", async () => {
    hub.lapse(ada.id);
    await signInAs(ada);
    expect(app.session.hasAccess()).toBe(false);
    expect(sessionState().planId).toBe(PLAN_ID);
  });

  it("is checked again when the API refuses a request with 402", async () => {
    await signInAs(ada);
    hub.lapse(ada.id);
    await expect(
      app.client.apiRequest("post", "/plans", {
        body: { template: null } as never,
      }),
    ).rejects.toMatchObject({ kind: "subscriptionRequired" });

    await waitFor(() => expect(app.session.hasAccess()).toBe(false));
    expect(hub.calls.subscriptionRefresh).toBe(1);
    expect(sessionState().status).toBe("signedIn");
  });

  it("asks the hub before locking the user out", async () => {
    // Access runs out in a second; the store renewed it meanwhile.
    hub.subscribe(ada.id, 1.2 / 86_400);
    await signInAs(ada);
    expect(app.session.hasAccess()).toBe(true);
    hub.subscribe(ada.id);

    await waitFor(() => expect(hub.calls.subscriptionRefresh).toBe(1), {
      timeout: 3000,
    });
    await waitFor(() =>
      expect(sessionState().accessUntil).toBeGreaterThan(Date.now() + 1000),
    );
    expect(app.session.hasAccess()).toBe(true);
  });

  it("asks again when a locked app comes back to the foreground", async () => {
    hub.lapse(ada.id);
    await signInAs(ada);
    expect(app.session.hasAccess()).toBe(false);
    hub.subscribe(ada.id);

    app.toForeground();
    await waitFor(() => expect(app.session.hasAccess()).toBe(true));
    // An app with access doesn't ask on every return.
    const asked = hub.calls.subscriptionRefresh;
    app.toForeground();
    expect(hub.calls.subscriptionRefresh).toBe(asked);
  });

  it("ends RevenueCat's customer at sign-out", async () => {
    await signInAs(ada);
    await waitFor(() => expect(store().userId).toBe(ada.id));
    await app.session.signOut();
    await waitFor(() => expect(store().userId).toBeNull());
  });
});

describe("signing out", () => {
  it("erases the user's data and keeps the device's", async () => {
    await signInAs(ada);
    await app.queryClient.fetchQuery(budgetQuery());
    app.storage.deviceStorage().set("settings.theme", "dark");
    const { access_token } = hub.tokensOf(ada.id)!;

    await app.session.signOut();

    expect(sessionState()).toEqual({
      status: "signedOut",
      userId: null,
      planId: null,
      accessUntil: null,
      ownAccessUntil: null,
      endedBecause: null,
    });
    expect(storeFile(`user.${ada.id}`)?.size ?? 0).toBe(0);
    expect(deviceFile()?.get("settings.theme")).toBe("dark");
    expect(deviceFile()?.has("session.userId")).toBe(false);
    expect(app.queryClient.getQueryCache().getAll()).toEqual([]);
    expect(await app.tokens.getAccessToken()).toBeNull();
    expect(await app.tokens.getRefreshToken()).toBeNull();
    await waitFor(() => expect(hub.calls.logout).toEqual([access_token]));

    reopen();
    await app.session.restoreSession();
    expect(sessionState().status).toBe("signedOut");
  });

  it("ends the hub's sign-in after the app sat idle", async () => {
    await signInAs(ada);
    hub.expireAccessToken(ada.id);
    await app.session.signOut();
    await waitFor(() => expect(hub.tokensOf(ada.id)).toBeUndefined());
  });

  it("signs out offline too", async () => {
    await signInAs(ada);
    server.use(http.all("*", () => HttpResponse.error()));
    await app.session.signOut();
    expect(sessionState().status).toBe("signedOut");
    expect(storeFile(`user.${ada.id}`)?.size ?? 0).toBe(0);
  });
});
