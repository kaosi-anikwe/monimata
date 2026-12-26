// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Who is signed in, which plan they're in, and the life of their data on the
 * phone:
 * - sign-in starts the user's encrypted store and query cache from empty, and
 *   finds their plan (none yet means onboarding isn't finished);
 * - opening the app restores a stored session from the cache at once, then
 *   checks it with the auth hub in the background;
 * - sign-out, or a session the hub has ended, erases the user's store, cache
 *   and tokens. Device settings stay.
 *
 * Access: the hub's access token says until when the user can use MoniMata
 * (`acc`), on their own trial or subscription (`own`) or on that of someone who
 * shares a plan with them. Without access the app shows only the paywall; the
 * API refuses everything else anyway. A 402 from anywhere asks the hub again,
 * since the token's word can be up to 15 minutes old.
 */
import type { PlanSummary } from "@monimata/shared-types";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { create } from "zustand";

import { apiKey, apiRequest } from "../api/client";
import { setSubscriptionRequiredHandler } from "../api/subscription";
import { forget, identify } from "../purchases/purchases";
import { appVersion } from "../config";
import { persistCache } from "../query/persistence";
import { queryClient } from "../query/queryClient";
import {
  eraseUserStorage,
  deviceStorage,
  userStorage,
} from "../storage/storage";
import {
  appleSignIn,
  getMe,
  googleSignIn,
  login,
  logout,
  meQuery,
  refreshSubscription,
  register,
  verifyRegistration,
} from "./gateway";
import { accessUntilOf, ownAccessUntilOf } from "./claims";
import { refreshAccessToken, setRefreshRejectedHandler } from "./refresh";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  onAccessToken,
  saveAccessToken,
  saveTokens,
} from "./tokens";
import type {
  AppleSignInRequest,
  CodeSent,
  GoogleSignInRequest,
  SignInRequest,
  SignInResponse,
  SignUpRequest,
  VerifySignUpRequest,
} from "./types";

/** Device store key: whose data is on the phone. */
const CURRENT_USER_KEY = "session.userId";
/** User store key: the plan the app shows. */
const CURRENT_PLAN_KEY = "session.planId";

export type SessionStatus = "restoring" | "signedOut" | "signedIn";

export type SessionState = {
  status: SessionStatus;
  userId: string | null;
  /**
   * The plan the app shows. Null while signed in means the user has no plan
   * yet: onboarding creates it.
   */
  planId: string | null;
  /**
   * When the user's access ends (ms since the epoch), from the access token:
   * their own, or a shared plan's. Null without any.
   */
  accessUntil: number | null;
  /** When their own trial or subscription ends; null without one. */
  ownAccessUntil: number | null;
  /**
   * Set when the session ended without the user signing out, or with their
   * account. `deleted` keeps the page that says so on screen.
   */
  endedBecause: "expired" | "deleted" | null;
};

export const useSession = create<SessionState>()(() => ({
  status: "restoring",
  userId: null,
  planId: null,
  accessUntil: null,
  ownAccessUntil: null,
  endedBecause: null,
}));

const accessOf = (token: string | null) => ({
  accessUntil: accessUntilOf(token),
  ownAccessUntil: ownAccessUntilOf(token),
});

onAccessToken((token) => {
  useSession.setState(accessOf(token));
});

const runs = (until: number | null) => until !== null && until > Date.now();

/** Whether the user can use MoniMata now, on whoever's subscription. */
export function hasAccess(
  state: SessionState = useSession.getState(),
): boolean {
  return runs(state.accessUntil);
}

/** Whether the user's own trial or subscription is running now. */
export function hasOwnAccess(
  state: SessionState = useSession.getState(),
): boolean {
  return runs(state.ownAccessUntil);
}

/** Whether `until` is still to come, re-checked the moment it passes. */
function useRuns(until: number | null): boolean {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (until === null || until <= now) return;
    // setTimeout can't wait longer than about 24 days; check again then.
    const wait = Math.min(until - now + 50, 2 ** 31 - 1);
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [until, now]);
  return until !== null && until > now;
}

/** `hasAccess`, re-checked the moment access runs out. */
export function useHasAccess(): boolean {
  return useRuns(useSession((state) => state.accessUntil));
}

/** `hasOwnAccess`, re-checked the moment it runs out. */
export function useHasOwnAccess(): boolean {
  return useRuns(useSession((state) => state.ownAccessUntil));
}

let restoring: Promise<void> | null = null;
let stopPersisting: (() => void) | null = null;

/** Call once at start-up; later calls return the same promise. */
export function restoreSession(): Promise<void> {
  restoring ??= restore();
  return restoring;
}

async function restore(): Promise<void> {
  const userId = deviceStorage().getString(CURRENT_USER_KEY) ?? null;
  const refreshToken = await getRefreshToken();
  if (!userId || !refreshToken) {
    await eraseLocalSession(userId);
    useSession.setState({ status: "signedOut", userId: null, planId: null });
    return;
  }
  await openUserData(userId);
  const planId = userStorage(userId).getString(CURRENT_PLAN_KEY) ?? null;
  useSession.setState({
    status: "signedIn",
    userId,
    planId,
    ...accessOf(await getAccessToken()),
    endedBecause: null,
  });
  void identify(userId);
  // Offline, these wait for a connection. A session the hub has ended signs
  // out through the refresh handler below.
  // Without a plan, onboarding looks for one (features/onboarding/finish).
  void queryClient.prefetchQuery(meQuery);
}

/** The plan to open of several: the first that isn't locked. */
export function firstPlan(plans: readonly PlanSummary[]): string | null {
  return (plans.find((plan) => !plan.is_locked) ?? plans[0])?.id ?? null;
}

/**
 * The user's first plan, or null when they have none. Sets it as the
 * current plan when found.
 */
export async function findPlan(): Promise<string | null> {
  const planId = firstPlan(await apiRequest("get", "/plans"));
  if (planId) choosePlan(planId);
  return planId;
}

/** Shows `planId` from now on (onboarding made it, or the user switched). */
export function choosePlan(planId: string): void {
  const { status, userId } = useSession.getState();
  if (status !== "signedIn" || !userId) return;
  userStorage(userId).set(CURRENT_PLAN_KEY, planId);
  useSession.setState({ planId });
}

/**
 * The user has just joined a plan. Someone else's subscription covers it, which
 * only a new access token says.
 */
export async function joinedPlan(): Promise<void> {
  try {
    await refreshAccessToken();
  } catch (error) {
    // With access already, the next token can say it.
    if (!hasAccess()) throw error;
  }
  plansChanged();
}

/**
 * The plan is gone, or the user is no longer in it: it was deleted, they left,
 * or they were removed, here or on another phone. Shows another of their
 * plans, or none, which opens the paywall or the questionnaire.
 */
export async function leavePlan(planId: string): Promise<void> {
  const shown = () => {
    const { status, userId, planId: current } = useSession.getState();
    return status === "signedIn" && current === planId ? userId : null;
  };
  if (!shown()) return;
  let next: string | null = null;
  try {
    const plans = await apiRequest("get", "/plans");
    next = firstPlan(plans.filter((plan) => plan.id !== planId));
    // The plan may have been what gave them access.
    await refreshAccessToken();
  } catch {
    // Onboarding looks for a plan again before it makes one.
  }
  const userId = shown();
  if (!userId) return;
  if (next) {
    choosePlan(next);
  } else {
    userStorage(userId).remove(CURRENT_PLAN_KEY);
    useSession.setState({ planId: null });
  }
  // What was saved of it on the phone goes too.
  queryClient.removeQueries({
    predicate: ({ queryKey }) => JSON.stringify(queryKey).includes(planId),
  });
  plansChanged();
}

/**
 * How a sign-in went: `newUser` when it created the account (sign-up, or a
 * first Google or Apple sign-in), and the address it signed in as.
 */
export type SignInResult = { newUser: boolean; email: string };

export async function signIn(
  credentials: SignInRequest,
): Promise<SignInResult> {
  return startSession(await login(credentials));
}

/**
 * Sign-up, step one: the hub checks the details and emails a 6-digit code.
 * No account exists until `completeSignUp` sends the code back.
 */
export function requestSignUp(details: SignUpRequest): Promise<CodeSent> {
  return register(details);
}

/** Sign-up, step two: the emailed code creates the account and signs in. */
export async function completeSignUp(
  request: VerifySignUpRequest,
): Promise<SignInResult> {
  return startSession(await verifyRegistration(request));
}

export async function signInWithGoogle(
  request: GoogleSignInRequest,
): Promise<SignInResult> {
  return startSession(await googleSignIn(request));
}

export async function signInWithApple(
  request: AppleSignInRequest,
): Promise<SignInResult> {
  return startSession(await appleSignIn(request));
}

async function startSession(tokens: SignInResponse): Promise<SignInResult> {
  await saveTokens(tokens);
  let user;
  let plans;
  try {
    // Who they are, and whether they have a plan: without one, onboarding
    // goes on to make it. With one but no access, their paywall is a lock
    // screen, with no second trial.
    [user, plans] = await Promise.all([getMe(), apiRequest("get", "/plans")]);
  } catch (error) {
    await clearTokens();
    throw error;
  }
  const planId = firstPlan(plans);
  const previous = deviceStorage().getString(CURRENT_USER_KEY);
  stopPersisting?.();
  stopPersisting = null;
  await queryClient.cancelQueries();
  queryClient.clear();
  if (previous && previous !== user.id) eraseUserStorage(previous);
  // Start empty: what's on disk may be stale, or restored from a backup.
  eraseUserStorage(user.id);
  deviceStorage().set(CURRENT_USER_KEY, user.id);
  await openUserData(user.id);
  if (planId) userStorage(user.id).set(CURRENT_PLAN_KEY, planId);
  queryClient.setQueryData(meQuery.queryKey, user);
  useSession.setState({
    status: "signedIn",
    userId: user.id,
    planId,
    endedBecause: null,
  });
  void identify(user.id);
  return { newUser: tokens.new_user, email: user.email };
}

let rechecking: Promise<boolean> | null = null;
let lastRecheck = 0;

/**
 * Asks the hub whether the user has access now (after a purchase, or when
 * the API said they don't), and takes the matching access token. Returns
 * whether they have access. Throws an `ApiError` when the hub can't say.
 */
export function recheckAccess(): Promise<boolean> {
  rechecking ??= (async () => {
    try {
      const result = await refreshSubscription();
      if (useSession.getState().status === "signedIn") {
        await saveAccessToken(result.access_token);
      }
      return hasAccess();
    } finally {
      lastRecheck = Date.now();
      rechecking = null;
    }
  })();
  return rechecking;
}

/**
 * Asks the hub again, at most every 30 seconds: a burst of refused requests
 * asks once, and a plan whose owner lapsed (the user's own access is fine)
 * doesn't ask on every request.
 */
function askAgain(): void {
  if (rechecking || Date.now() - lastRecheck < 30_000) return;
  if (useSession.getState().status !== "signedIn") return;
  void recheckAccess()
    .catch(() => {})
    // Which plans are locked: another owner's may be, and the user's not.
    .finally(plansChanged);
}

function plansChanged(): void {
  void queryClient.invalidateQueries({ queryKey: apiKey("/plans") });
}

setSubscriptionRequiredHandler(askAgain);

// The token's end date is only what the hub knew when it was issued: a
// renewal since then moved it. Ask before locking the user out, and again
// whenever a locked app comes back (renewed in the store app, or on another
// phone, or the store's word reached the hub late).
let accessTimer: ReturnType<typeof setTimeout> | null = null;
useSession.subscribe((state, previous) => {
  // Subscribing, or no longer, locks and unlocks the user's own plans.
  if (
    state.userId === previous.userId &&
    state.ownAccessUntil !== previous.ownAccessUntil
  ) {
    plansChanged();
  }
  if (state.accessUntil === previous.accessUntil) return;
  if (accessTimer) clearTimeout(accessTimer);
  accessTimer = null;
  const left = (state.accessUntil ?? 0) - Date.now();
  // setTimeout can't wait longer than about 24 days; a later end date is
  // checked again when the app next starts.
  if (left > 0 && left < 2 ** 31 - 1) {
    accessTimer = setTimeout(askAgain, left + 50);
  }
});
AppState.addEventListener("change", (status) => {
  if (status === "active" && !hasAccess()) askAgain();
});

type SignOutTask = (accessToken: string | null) => Promise<unknown>;
const signOutTasks = new Set<SignOutTask>();

/**
 * Runs `task` at each sign-out, for work the server must hear about before
 * the phone forgets the user (removing the phone's push token). It gets the
 * session's access token, or null when the session had expired. Best effort:
 * sign-out doesn't wait for it. Returns a function that stops it.
 */
export function onSignOut(task: SignOutTask): () => void {
  signOutTasks.add(task);
  return () => signOutTasks.delete(task);
}

/** Ends the session and erases the user's data from the phone. */
export async function signOut(
  reason: SessionState["endedBecause"] = null,
): Promise<void> {
  const { status, userId } = useSession.getState();
  if (status === "signedOut") return;
  const [accessToken, refreshToken] = await Promise.all([
    getAccessToken(),
    getRefreshToken(),
  ]);
  useSession.setState({
    status: "signedOut",
    userId: null,
    planId: null,
    endedBecause: reason,
  });
  await eraseLocalSession(userId);
  void forget();
  // Best effort: the phone has already forgotten the session. The tokens of
  // an expired session, or a deleted account, no longer work anywhere.
  const over = reason !== null;
  for (const task of signOutTasks) {
    task(over ? null : accessToken).catch(() => {});
  }
  if (accessToken && !over) {
    logout(accessToken, refreshToken).catch(() => {});
  }
}

async function openUserData(userId: string): Promise<void> {
  stopPersisting?.();
  stopPersisting = await persistCache(
    queryClient,
    userStorage(userId),
    appVersion,
  );
}

async function eraseLocalSession(userId: string | null): Promise<void> {
  stopPersisting?.();
  stopPersisting = null;
  await queryClient.cancelQueries();
  queryClient.clear();
  if (userId) eraseUserStorage(userId);
  deviceStorage().remove(CURRENT_USER_KEY);
  await clearTokens();
}

setRefreshRejectedHandler(() => {
  void signOut("expired");
});

/** The signed-in user's profile, from the cache first. */
export function useCurrentUser() {
  const signedIn = useSession((state) => state.status === "signedIn");
  return useQuery({ ...meQuery, enabled: signedIn });
}
