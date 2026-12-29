// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Counts how far people get in onboarding, where they heard of MoniMata and
 * their goals, so we know which step loses them. The counts are anonymous:
 * each is sent on its own, with nothing about who sent it (even once they're
 * signed in) or what else they answered, and never their name, household or
 * debts.
 */
import type { OnboardingCount } from "@monimata/shared-types";

import { anonymousFetch, apiRequest } from "@/lib/api/client";
import { deviceStorage } from "@/lib/storage/storage";

import { useOnboarding, type Step } from "./store";

type Point = OnboardingCount["reached"];

const POINTS: Partial<Record<Step, Point>> = {
  firstName: "first_name",
  heardFrom: "heard_from",
  goals: "goals",
  household: "household",
  debts: "debts",
  transport: "transport",
  fun: "fun",
  building: "finished",
  createAccount: "create_account",
  paywall: "paywall",
  ready: "ready",
};

/**
 * Counted only on a phone that finished the questions. Someone with an account
 * already can sign in straight to the paywall, and isn't new.
 */
const AFTER_QUESTIONS: readonly Point[] = [
  "create_account",
  "paywall",
  "ready",
];

/** The points this phone has counted. Kept for good, so each counts once. */
const KEY = "onboarding.counted";

function counted(): Point[] {
  try {
    return JSON.parse(deviceStorage().getString(KEY) ?? "[]") as Point[];
  } catch {
    return [];
  }
}

function reach(step: Step): void {
  const reached = POINTS[step];
  if (!reached) return;
  const before = counted();
  if (before.includes(reached)) return;
  if (AFTER_QUESTIONS.includes(reached) && !before.includes("finished")) return;
  deviceStorage().set(KEY, JSON.stringify([...before, reached]));
  const { heardFrom, goals } = useOnboarding.getState().answers;
  const body: OnboardingCount = { reached };
  // An answer goes with the question after it, once it's been given.
  if (reached === "goals") body.heard_from = heardFrom;
  if (reached === "household") body.goals = goals;
  // One that doesn't arrive is lost. Nobody should wait for it, or hear of it.
  apiRequest("post", "/counts/onboarding", {
    body,
    fetch: anonymousFetch,
  }).catch(() => {});
}

/** Counts each point as it's reached. Returns the unsubscribe. */
export function countProgress(): () => void {
  reach(useOnboarding.getState().step);
  return useOnboarding.subscribe((state, previous) => {
    if (state.step !== previous.step) reach(state.step);
  });
}
