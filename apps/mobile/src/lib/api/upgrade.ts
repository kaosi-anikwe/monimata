// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { create } from "zustand";

/**
 * Set when the API answers 426: this app version is below its minimum.
 * A page over the whole app then leads to the new one (UpgradeCover).
 */
export const useUpgradeRequired = create<{ required: boolean }>(() => ({
  required: false,
}));

export function markUpgradeRequired(): void {
  useUpgradeRequired.setState({ required: true });
}
