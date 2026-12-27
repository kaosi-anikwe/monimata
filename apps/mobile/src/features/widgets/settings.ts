// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What the user chose for their widgets. In the user's store, so signing out
 * erases it: which category the Ready to Assign widget shows instead, for each
 * plan. The phone's own: how solid their background is.
 */
import { create } from "zustand";

import { useSession } from "@/lib/auth/session";
import { deviceStorage, userStorage } from "@/lib/storage/storage";

import { OPACITIES, type Opacity } from "./colors";

const OPACITY_KEY = "widgets.opacity";
const categoryKey = (planId: string) => `widgets.${planId}.category`;

type WidgetSettings = {
  categoryId: string | null;
  opacity: Opacity;
};

function stored(): WidgetSettings {
  const { userId, planId } = useSession.getState();
  const saved = deviceStorage().getString(OPACITY_KEY);
  const opacity = OPACITIES.find((choice) => choice === saved) ?? "100";
  if (!userId) return { categoryId: null, opacity };
  const store = userStorage(userId);
  return {
    categoryId: (planId && store.getString(categoryKey(planId))) || null,
    opacity,
  };
}

export const useWidgetSettings = create<WidgetSettings>()(stored);

useSession.subscribe((state, previous) => {
  if (state.userId !== previous.userId || state.planId !== previous.planId) {
    useWidgetSettings.setState(stored());
  }
});

/** Null: Ready to Assign. */
export function chooseCategory(categoryId: string | null): void {
  const { userId, planId } = useSession.getState();
  if (!userId || !planId) return;
  const store = userStorage(userId);
  if (categoryId) store.set(categoryKey(planId), categoryId);
  else store.remove(categoryKey(planId));
  useWidgetSettings.setState({ categoryId });
}

export function setOpacity(opacity: Opacity): void {
  deviceStorage().set(OPACITY_KEY, opacity);
  useWidgetSettings.setState({ opacity });
}
