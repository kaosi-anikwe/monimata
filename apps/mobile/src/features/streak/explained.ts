// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Whether the user has been told how a Streak works. Kept on the phone, as
 * what they know doesn't change with the account.
 */
import { create } from "zustand";

import { deviceStorage } from "@/lib/storage/storage";

const KEY = "streak.explained";

export const useExplained = create<{ explained: boolean }>()(() => ({
  explained: deviceStorage().getBoolean(KEY) ?? false,
}));

export function streakExplained(): void {
  deviceStorage().set(KEY, true);
  useExplained.setState({ explained: true });
}
