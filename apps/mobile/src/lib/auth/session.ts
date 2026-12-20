/**
 * Who is signed in, which plan they're in, and the life of their data on the
 * phone:
 * - sign-in starts the user's encrypted store and query cache from empty, and
 *   finds their plan (none yet means onboarding isn't finished);
 * - opening the app restores a stored session from the cache at once, then
 *   checks it with the auth hub in the background;
 * - sign-out, or a session the hub has ended, erases the user's store, cache
 *   and tokens. Device settings stay.
 */
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";

import { apiRequest } from "../api/client";
import { appVersion } from "../config";
import { persistCache } from "../query/persistence";
import { queryClient } from "../query/queryClient";
import {
  deleteUserStorage,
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
  register,
  verifyRegistration,
} from "./gateway";
import { setRefreshRejectedHandler } from "./refresh";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from "./tokens";
import type {
  AppleSignInRequest,
  GoogleSignInRequest,
  SignInRequest,
  SignInResponse,
  SignUpPending,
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
  /** Set when the session ended without the user signing out. */
  endedBecause: "expired" | null;
};

export const useSession = create<SessionState>()(() => ({
  status: "restoring",
  userId: null,
  planId: null,
  endedBecause: null,
}));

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
    endedBecause: null,
  });
  // Offline, these wait for a connection. A session the hub has ended signs
  // out through the refresh handler below.
  void queryClient.prefetchQuery(meQuery);
  if (!planId) void findPlan().catch(() => {});
}

/**
 * The user's first plan, or null when they have none. Sets it as the
 * current plan when found.
 */
export async function findPlan(): Promise<string | null> {
  const plans = await apiRequest("get", "/plans");
  const planId = plans[0]?.id ?? null;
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

/** How a sign-in went: `newUser` when it created the account (sign-up, or a first Google or Apple sign-in). */
export type SignInResult = { newUser: boolean };

export async function signIn(
  credentials: SignInRequest,
): Promise<SignInResult> {
  return startSession(await login(credentials));
}

/**
 * Sign-up, step one: the hub checks the details and emails a 6-digit code.
 * No account exists until `completeSignUp` sends the code back.
 */
export function requestSignUp(details: SignUpRequest): Promise<SignUpPending> {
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
    // goes on to make it.
    [user, plans] = await Promise.all([getMe(), apiRequest("get", "/plans")]);
  } catch (error) {
    await clearTokens();
    throw error;
  }
  const planId = plans[0]?.id ?? null;
  const previous = deviceStorage().getString(CURRENT_USER_KEY);
  stopPersisting?.();
  stopPersisting = null;
  await queryClient.cancelQueries();
  queryClient.clear();
  if (previous && previous !== user.id) deleteUserStorage(previous);
  // Start empty: what's on disk may be stale, or restored from a backup.
  deleteUserStorage(user.id);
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
  return { newUser: tokens.new_user };
}

/** Ends the session and erases the user's data from the phone. */
export async function signOut(
  reason: SessionState["endedBecause"] = null,
): Promise<void> {
  const { status, userId } = useSession.getState();
  if (status === "signedOut") return;
  const accessToken = await getAccessToken();
  useSession.setState({
    status: "signedOut",
    userId: null,
    planId: null,
    endedBecause: reason,
  });
  await eraseLocalSession(userId);
  // Best effort: the phone has already forgotten the session.
  if (accessToken && reason !== "expired") logout(accessToken).catch(() => {});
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
  if (userId) deleteUserStorage(userId);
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
