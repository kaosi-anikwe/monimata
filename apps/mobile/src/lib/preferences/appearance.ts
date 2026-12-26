// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Appearance: light, dark, or as the phone is set. A device setting: it
 * survives sign-out and relaunching.
 *
 * It's given to the platform, not only to our own theme, so native controls,
 * menus, sheets and the keyboard follow it too. `useColorScheme` then says the
 * chosen one, which the theme already listens to.
 */
import { Appearance } from "react-native";
import { create } from "zustand";

import { deviceStorage } from "../storage/storage";

const KEY = "preferences.appearance";

const CHOICES = ["system", "light", "dark"] as const;
export type AppearanceChoice = (typeof CHOICES)[number];

function stored(): AppearanceChoice {
  const value = deviceStorage().getString(KEY);
  return CHOICES.find((choice) => choice === value) ?? "system";
}

function apply(choice: AppearanceChoice): void {
  Appearance.setColorScheme(choice === "system" ? "auto" : choice);
}

export const useAppearance = create<{ choice: AppearanceChoice }>()(() => ({
  choice: stored(),
}));

// Before anything is drawn, so the app never opens in the other scheme.
if (useAppearance.getState().choice !== "system") {
  apply(useAppearance.getState().choice);
}

export function setAppearance(choice: AppearanceChoice): void {
  deviceStorage().set(KEY, choice);
  apply(choice);
  useAppearance.setState({ choice });
}
