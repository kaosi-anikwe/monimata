// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What the Plan tab is showing: the month (this month on every launch, like
 * YNAB), which category groups are collapsed, and whether categories show
 * as rings or bars. Collapsed groups are kept per plan, and the rings or
 * bars choice per user, in the user's store, so both are erased at sign-out.
 */
import { useCallback, useMemo } from "react";
import { create } from "zustand";

import { useSession } from "@/lib/auth/session";
import { userStorage } from "@/lib/storage/storage";

import { currentMonth, type Month } from "./month";
import { FILTER_VIEWS, type FilterView } from "./views";

type PlanView = {
  month: Month;
  /** Collapsed group ids by `${userId}:${planId}`; read from storage on first use. */
  collapsed: Record<string, string[]>;
  /** Rings or bars by user id; read from storage on first use. */
  categoryView: Record<string, CategoryView>;
  /** The filter view by `${userId}:${planId}`; read from storage on first use. */
  filterView: Record<string, FilterView>;
  /** Categories or Spotlight by `${userId}:${planId}`; read from storage on first use. */
  mode: Record<string, PlanMode>;
};

/** What the Plan lists under Ready to Assign. */
export type PlanMode = "categories" | "spotlight";

/** How a category shows its month: a ring round its emoji, or a bar. */
export type CategoryView = "rings" | "bars";

export const usePlanView = create<PlanView>()(() => ({
  month: currentMonth(),
  collapsed: {},
  categoryView: {},
  filterView: {},
  mode: {},
}));

export function selectMonth(month: Month): void {
  usePlanView.setState({ month });
}

const collapsedKey = (planId: string) => `plan.${planId}.collapsedGroups`;

function storedCollapsed(userId: string, planId: string): string[] {
  const raw = userStorage(userId).getString(collapsedKey(planId));
  if (!raw) return [];
  try {
    const ids: unknown = JSON.parse(raw);
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** The current plan's collapsed groups, and a toggle for one. */
export function useCollapsedGroups(): {
  isCollapsed: (groupId: string) => boolean;
  toggle: (groupId: string) => void;
} {
  const userId = useSession((state) => state.userId);
  const planId = useSession((state) => state.planId);
  const key = userId && planId ? `${userId}:${planId}` : null;
  const ids = usePlanView((state) => (key ? state.collapsed[key] : undefined));
  const collapsed = useMemo(
    () => ids ?? (userId && planId ? storedCollapsed(userId, planId) : []),
    [ids, userId, planId],
  );

  const isCollapsed = useCallback(
    (groupId: string) => collapsed.includes(groupId),
    [collapsed],
  );
  const toggle = useCallback(
    (groupId: string) => {
      if (!userId || !planId || !key) return;
      const next = collapsed.includes(groupId)
        ? collapsed.filter((id) => id !== groupId)
        : [...collapsed, groupId];
      userStorage(userId).set(collapsedKey(planId), JSON.stringify(next));
      usePlanView.setState((state) => ({
        collapsed: { ...state.collapsed, [key]: next },
      }));
    },
    [collapsed, userId, planId, key],
  );
  return { isCollapsed, toggle };
}

const CATEGORY_VIEW_KEY = "plan.categoryView";

/** The user's rings or bars choice (rings until they pick), and a setter. */
export function useCategoryView(): [
  CategoryView,
  (view: CategoryView) => void,
] {
  const userId = useSession((state) => state.userId);
  const chosen = usePlanView((state) =>
    userId ? state.categoryView[userId] : undefined,
  );
  const view: CategoryView =
    chosen ??
    (userId && userStorage(userId).getString(CATEGORY_VIEW_KEY) === "rings"
      ? "rings"
      : "bars");
  const setView = useCallback(
    (next: CategoryView) => {
      if (!userId) return;
      userStorage(userId).set(CATEGORY_VIEW_KEY, next);
      usePlanView.setState((state) => ({
        categoryView: { ...state.categoryView, [userId]: next },
      }));
    },
    [userId],
  );
  return [view, setView];
}

const filterKey = (planId: string) => `plan.${planId}.filterView`;

function storedFilter(userId: string, planId: string): FilterView {
  const raw = userStorage(userId).getString(filterKey(planId));
  return FILTER_VIEWS.find((v) => v.id === raw)?.id ?? "all";
}

/** The current plan's filter view (All until one is picked), and a setter. */
export function useFilterView(): [FilterView, (view: FilterView) => void] {
  const userId = useSession((state) => state.userId);
  const planId = useSession((state) => state.planId);
  const key = userId && planId ? `${userId}:${planId}` : null;
  const chosen = usePlanView((state) =>
    key ? state.filterView[key] : undefined,
  );
  const view =
    chosen ?? (userId && planId ? storedFilter(userId, planId) : "all");
  const setView = useCallback(
    (next: FilterView) => {
      if (!userId || !planId || !key) return;
      userStorage(userId).set(filterKey(planId), next);
      usePlanView.setState((state) => ({
        filterView: { ...state.filterView, [key]: next },
      }));
    },
    [userId, planId, key],
  );
  return [view, setView];
}

const modeKey = (planId: string) => `plan.${planId}.mode`;

/** The current plan's Categories or Spotlight (Categories until picked), and a setter. */
export function usePlanMode(): [PlanMode, (mode: PlanMode) => void] {
  const userId = useSession((state) => state.userId);
  const planId = useSession((state) => state.planId);
  const key = userId && planId ? `${userId}:${planId}` : null;
  const chosen = usePlanView((state) => (key ? state.mode[key] : undefined));
  const mode: PlanMode =
    chosen ??
    (userId &&
    planId &&
    userStorage(userId).getString(modeKey(planId)) === "spotlight"
      ? "spotlight"
      : "categories");
  const setMode = useCallback(
    (next: PlanMode) => {
      if (!userId || !planId || !key) return;
      userStorage(userId).set(modeKey(planId), next);
      usePlanView.setState((state) => ({
        mode: { ...state.mode, [key]: next },
      }));
    },
    [userId, planId, key],
  );
  return [mode, setMode];
}
