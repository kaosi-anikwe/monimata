// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { requireOptionalNativeModule } from "expo";

/**
 * Android only: leaves the app's picture out of the app switcher
 * (modules/android-app-switcher). iOS takes its picture later, once the lock's
 * cover has been drawn.
 */
export const appSwitcher = requireOptionalNativeModule<{
  setHidden(hidden: boolean): void;
}>("AppSwitcher");
