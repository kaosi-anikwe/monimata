// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Keeps the widgets saying what the app knows. While the app is open they
 * follow what it reads; when a push arrives with it closed, it reads their
 * figures again.
 */
import { hashKey, useQuery, type QueryKey } from "@tanstack/react-query";
import { Appearance, AppState, PixelRatio } from "react-native";

import { budgetQuery } from "@/features/plan/api/budget";
import { prioritiesQuery } from "@/features/plan/api/targets";
import { currentMonth, lagosClock } from "@/features/plan/month";
import { reviewCountQuery } from "@/features/review/api/review";
import { streakQuery } from "@/features/streak/api/streak";
import { hasAccess, restoreSession, useSession } from "@/lib/auth/session";
import { DEFAULT_CURRENCY } from "@/lib/money/currencies";
import { planQuery } from "@/lib/plan/currentPlan";
import { plansQuery } from "@/lib/plan/plans";
import { queryClient } from "@/lib/query/queryClient";

import { seeThrough, widgetColors } from "./colors";
import { useWidgetSettings } from "./settings";
import { WIDGETS, type WidgetName } from "./types";
import { viewsOf, type Facts } from "./views";
import { draw } from "./widgets";

const dayOf = (time: number) =>
  lagosClock(new Date(time)).toISOString().slice(0, 10);

function facts(): Facts {
  const session = useSession.getState();
  const { planId } = session;
  const { categoryId } = useWidgetSettings.getState();
  const month = currentMonth();
  const base = {
    month,
    categoryId,
    currency: DEFAULT_CURRENCY,
  };
  if (session.status !== "signedIn" || !planId) {
    return { ...base, state: "signedOut" };
  }
  const read = queryClient.getQueryData.bind(queryClient);
  const locked =
    !hasAccess(session) ||
    read(plansQuery.queryKey)?.find((plan) => plan.id === planId)?.is_locked;
  if (locked) return { ...base, state: "locked" };
  const plan = read(planQuery(planId).queryKey);
  const streak = queryClient.getQueryState(streakQuery().queryKey);
  return {
    ...base,
    state: "ready",
    currency: plan?.currency ?? DEFAULT_CURRENCY,
    // Without its currency, an amount could be in the wrong one.
    budget: plan && read(budgetQuery(planId, month).queryKey),
    priorityIds: read(prioritiesQuery(planId).queryKey)?.category_ids,
    toReview: read(reviewCountQuery(planId).queryKey)?.count,
    streak: streak?.data && {
      days: streak.data.days,
      lit: streak.data.reviewed_today,
      day: dayOf(streak.dataUpdatedAt),
    },
  };
}

/** What each widget was last given, to leave alone the ones it didn't change. */
const last = new Map<WidgetName, string>();

/** Draws the widgets from what the phone has. */
export function drawWidgets(): void {
  // The phone hasn't said who is signed in yet.
  if (useSession.getState().status === "restoring") return;
  const views = viewsOf(facts());
  const { opacity } = useWidgetSettings.getState();
  const textScale = PixelRatio.getFontScale();
  const colors = {
    light: seeThrough(widgetColors.light, opacity),
    dark: seeThrough(widgetColors.dark, opacity),
  };
  for (const name of WIDGETS) {
    // In the phone's dark mode it draws other colours.
    const said = JSON.stringify([
      views[name],
      opacity,
      textScale,
      Appearance.getColorScheme(),
    ]);
    if (last.get(name) === said) continue;
    try {
      draw(name, { ...views[name], colors, textScale });
      last.set(name, said);
    } catch {
      // A build from before there were widgets.
    }
  }
}

let waiting: ReturnType<typeof setTimeout> | null = null;

/** Several things can change at once, such as every query after an answer in
 * Review. */
function drawSoon(): void {
  waiting ??= setTimeout(() => {
    waiting = null;
    drawWidgets();
  }, 300);
}

/** Whether a widget shows something from this query. */
function isShown(queryKey: QueryKey): boolean {
  const planId = useSession.getState().planId ?? "";
  return [
    plansQuery,
    planQuery(planId),
    budgetQuery(planId, currentMonth()),
    prioritiesQuery(planId),
    reviewCountQuery(planId),
    streakQuery(),
  ].some((query) => hashKey(query.queryKey) === hashKey(queryKey));
}

/**
 * Follows everything the widgets show. Call once at start-up. The app may be
 * closed right after a change, so what's waiting is drawn as it leaves.
 */
export function followWidgets(): () => void {
  const stops = [
    useSession.subscribe(drawSoon),
    useWidgetSettings.subscribe(drawSoon),
    queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      if (isShown(event.query.queryKey)) drawSoon();
    }),
  ];
  const app = AppState.addEventListener("change", (status) => {
    if (status === "active") drawSoon();
    else if (waiting) {
      clearTimeout(waiting);
      waiting = null;
      drawWidgets();
    }
  });
  const mode = Appearance.addChangeListener(drawSoon);
  drawSoon();
  return () => {
    mode.remove();
    stops.forEach((stop) => stop());
    app.remove();
  };
}

/**
 * Reads this month's budget and the Top Priorities while a plan is open, so
 * that a change reads them again whichever screen or month is in front. The
 * Plan's header and the tabs keep the rest.
 */
export function useWidgetFigures(allowed: boolean): void {
  const planId = useSession((state) => state.planId) ?? "";
  const enabled = allowed && planId !== "";
  const quiet = { enabled, notifyOnChangeProps: [] };
  useQuery({ ...budgetQuery(planId, currentMonth()), ...quiet });
  useQuery({ ...prioritiesQuery(planId), ...quiet });
}

/** A push arrived while the app isn't on screen: reads what the widgets show
 * again. What can't be read stays as it was. */
export async function refreshWidgets(): Promise<void> {
  await restoreSession();
  const { status, planId } = useSession.getState();
  if (status === "signedIn" && planId) {
    // Android tells an app in the background that it's offline: try anyway.
    const now = { staleTime: 0, networkMode: "always" } as const;
    await Promise.allSettled([
      queryClient.query({ ...plansQuery, ...now }),
      queryClient.query({ ...planQuery(planId), ...now }),
      queryClient.query({
        ...budgetQuery(planId, currentMonth()),
        ...now,
      }),
      queryClient.query({ ...prioritiesQuery(planId), ...now }),
      queryClient.query({ ...reviewCountQuery(planId), ...now }),
      queryClient.query({ ...streakQuery(), ...now }),
    ]);
  }
  drawWidgets();
}
