/**
 * Who is signed in, and the life of their data on the phone:
 * - sign-in starts the user's encrypted store and query cache from empty;
 * - opening the app restores a stored session from the cache at once, then
 *   checks it with the auth hub in the background;
 * - sign-out, or a session the hub has ended, erases the user's store, cache
 *   and tokens. Device settings stay.
 */
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";

import { appVersion } from "../config";
import { persistCache } from "../query/persistence";
import { queryClient } from "../query/queryClient";
import {
  deleteUserStorage,
  deviceStorage,
  userStorage,
} from "../storage/storage";
import { getMe, login, logout, meQuery, register } from "./gateway";
import { setRefreshRejectedHandler } from "./refresh";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from "./tokens";
import type { SignInRequest, SignUpRequest, TokenPair } from "./types";

/** Device store key: whose data is on the phone. */
const CURRENT_USER_KEY = "session.userId";

export type SessionStatus = "restoring" | "signedOut" | "signedIn";

export type SessionState = {
  status: SessionStatus;
  userId: string | null;
  /** Set when the session ended without the user signing out. */
  endedBecause: "expired" | null;
};

export const useSession = create<SessionState>()(() => ({
  status: "restoring",
  userId: null,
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
    useSession.setState({ status: "signedOut", userId: null });
    return;
  }
  await openUserData(userId);
  useSession.setState({ status: "signedIn", userId, endedBecause: null });
  // Offline, this waits for a connection. A session the hub has ended signs
  // out through the refresh handler below.
  void queryClient.prefetchQuery(meQuery);
}

export async function signIn(credentials: SignInRequest): Promise<void> {
  await startSession(await login(credentials));
}

export async function signUp(details: SignUpRequest): Promise<void> {
  await startSession(await register(details));
}

async function startSession(tokens: TokenPair): Promise<void> {
  await saveTokens(tokens);
  let user;
  try {
    user = await getMe();
  } catch (error) {
    await clearTokens();
    throw error;
  }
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
  queryClient.setQueryData(meQuery.queryKey, user);
  useSession.setState({
    status: "signedIn",
    userId: user.id,
    endedBecause: null,
  });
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
