// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { isOnlineState } from "../managers";

it.each([
  [{ isConnected: true, isInternetReachable: true }, true],
  // Reachability is still being checked.
  [{ isConnected: true, isInternetReachable: undefined }, true],
  // Connected to Wi-Fi without internet.
  [{ isConnected: true, isInternetReachable: false }, false],
  [{ isConnected: false, isInternetReachable: false }, false],
])("%o counts as online: %s", (state, online) => {
  expect(isOnlineState(state)).toBe(online);
});
