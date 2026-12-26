// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { requireOptionalNativeModule } from "expo";

/**
 * `modules/ios-pushes`. With the app closed, iOS may pause it again before its
 * JavaScript has started and sent a Confirm, so the module sends every one, with
 * the pass that came in the push. It needs to know where. Null on Android and in
 * older iOS builds.
 */
export const iosButtons = requireOptionalNativeModule<{
  confirmAt: (address: string) => void;
}>("PushButtons");
