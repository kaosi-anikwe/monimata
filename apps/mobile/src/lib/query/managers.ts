// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Tells React Query when the phone is online (queries pause offline and show
 * the cache) and when the app is in the foreground (stale queries refetch).
 */
import { focusManager, onlineManager } from "@tanstack/react-query";
import * as Network from "expo-network";
import { AppState } from "react-native";

/** `isInternetReachable` is null while unknown; that doesn't count as offline. */
export function isOnlineState(state: Network.NetworkState): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/** Call once at start-up. Returns a function that disconnects both. */
export function connectQueryManagers(): () => void {
  onlineManager.setEventListener((setOnline) => {
    Network.getNetworkStateAsync()
      .then((state) => setOnline(isOnlineState(state)))
      .catch(() => {});
    const subscription = Network.addNetworkStateListener((state) =>
      setOnline(isOnlineState(state)),
    );
    return () => subscription.remove();
  });

  const appState = AppState.addEventListener("change", (status) => {
    focusManager.setFocused(status === "active");
  });

  return () => {
    appState.remove();
    onlineManager.setEventListener(() => undefined);
  };
}
