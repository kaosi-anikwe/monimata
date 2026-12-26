// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Hide amounts: the eye, on every screen that's mostly amounts, hides all of
 * them through the app, for looking at a budget in public. A device setting:
 * it survives sign-out and relaunching, and `<Amount>` reads it.
 */
import { create } from "zustand";

import { deviceStorage } from "../storage/storage";

const KEY = "preferences.amountsHidden";

type AmountsHidden = { hidden: boolean };

export const useAmountsHidden = create<AmountsHidden>()(() => ({
  hidden: deviceStorage().getBoolean(KEY) ?? false,
}));

/**
 * A message that may say an amount, written for either setting. Whoever shows
 * it picks, so a message kept from before the eye was turned still follows it.
 */
export type AmountMessage = string | ((hidden: boolean) => string);

export function messageText(message: AmountMessage, hidden: boolean): string {
  return typeof message === "string" ? message : message(hidden);
}

export function setAmountsHidden(hidden: boolean): void {
  deviceStorage().set(KEY, hidden);
  useAmountsHidden.setState({ hidden });
}

export function toggleAmountsHidden(): void {
  setAmountsHidden(!useAmountsHidden.getState().hidden);
}
