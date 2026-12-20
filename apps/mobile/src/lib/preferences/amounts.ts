/**
 * Hide amounts (Q83): the eye on the Plan hides every amount in the app, for
 * looking at a budget in public. A device setting: it survives sign-out and
 * relaunching, and `<Amount>` reads it.
 */
import { create } from "zustand";

import { deviceStorage } from "../storage/storage";

const KEY = "preferences.amountsHidden";

type AmountsHidden = { hidden: boolean };

export const useAmountsHidden = create<AmountsHidden>()(() => ({
  hidden: deviceStorage().getBoolean(KEY) ?? false,
}));

export function setAmountsHidden(hidden: boolean): void {
  deviceStorage().set(KEY, hidden);
  useAmountsHidden.setState({ hidden });
}

export function toggleAmountsHidden(): void {
  setAmountsHidden(!useAmountsHidden.getState().hidden);
}
