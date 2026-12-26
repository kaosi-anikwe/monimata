// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Who shares a plan, and changing that: MoniMata Together. */
import type { PlanInvite } from "@monimata/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Share } from "react-native";

import { forgetPlan } from "@/features/plan/api/plan";
import { openPlan } from "@/features/plan/switching";
import { say } from "@/features/transactions/notice";
import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { refreshAccessToken } from "@/lib/auth/refresh";
import {
  choosePlan,
  hasAccess,
  joinedPlan,
  useSession,
} from "@/lib/auth/session";
import { plansQuery } from "@/lib/plan/plans";

import { forgetInvite, usePendingInvite } from "../pending";

const inPlan = (planId: string) => ({ params: { path: { plan_id: planId } } });

const togetherQuery = (planId: string) =>
  apiQuery("/plans/{plan_id}/together", inPlan(planId));

export function useTogether(planId: string) {
  return useQuery(togetherQuery(planId));
}

/** Reads again who's in the plan, and how the list of plans says it. */
function useRefresh(planId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: plansQuery.queryKey });
    void queryClient.invalidateQueries({
      queryKey: apiKey("/plans/{plan_id}"),
    });
    return queryClient.invalidateQueries({
      queryKey: togetherQuery(planId).queryKey,
    });
  };
}

/** Opens the phone's share sheet with the invite's link. */
export function shareInvite(planName: string, link: string) {
  return Share.share({
    message: `Join my plan “${planName}” on MoniMata: ${link}`,
  });
}

/**
 * Invites one more person: someone the owner already shares with, who's told
 * in the app, or whoever they send the link to, which opens to be sent.
 */
export function useInvite(planId: string, planName: string) {
  const refresh = useRefresh(planId);
  return useMutation({
    mutationFn: (userId: string | null): Promise<PlanInvite> =>
      apiRequest("post", "/plans/{plan_id}/invites", {
        ...inPlan(planId),
        body: { user_id: userId },
      }),
    onSuccess: async (invite) => {
      void refresh();
      if (invite.link) await shareInvite(planName, invite.link);
      else say(`${invite.name} can join from their Updates.`);
    },
  });
}

export function useCancelInvite(planId: string) {
  const refresh = useRefresh(planId);
  return useMutation({
    mutationFn: (inviteId: string) =>
      apiRequest("delete", "/plans/{plan_id}/invites/{invite_id}", {
        params: { path: { plan_id: planId, invite_id: inviteId } },
      }),
    onSuccess: refresh,
  });
}

export function useRemoveMember(planId: string) {
  const queryClient = useQueryClient();
  const refresh = useRefresh(planId);
  return useMutation({
    mutationFn: (userId: string) =>
      apiRequest("delete", "/plans/{plan_id}/members/{user_id}", {
        params: { path: { plan_id: planId, user_id: userId } },
      }),
    onSuccess: () => {
      // The accounts they added are closed now.
      void queryClient.invalidateQueries({
        queryKey: apiKey("/plans/{plan_id}/accounts"),
      });
      return refresh();
    },
  });
}

export function useHandOver(planId: string) {
  const refresh = useRefresh(planId);
  return useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest("post", "/plans/{plan_id}/owner", {
        ...inPlan(planId),
        body: { user_id: userId },
      });
      // The new owner's subscription may be what lets this one in now. If the
      // hub can't be reached, the next request asks again.
      await refreshAccessToken().catch(() => {});
    },
    onSuccess: refresh,
  });
}

/** Takes the user out of the plan. `close` shuts the sheet that asked. */
export function useLeave(planId: string, planName: string, close: () => void) {
  const userId = useSession((state) => state.userId) ?? "";
  return useMutation({
    mutationFn: () =>
      apiRequest("delete", "/plans/{plan_id}/members/{user_id}", {
        params: { path: { plan_id: planId, user_id: userId } },
      }),
    onSuccess: async () => {
      close();
      await forgetPlan(planId);
      say(`You've left ${planName}.`);
      // Without another plan the app has already given way to onboarding.
      if (useSession.getState().planId) router.dismissTo("/");
    },
  });
}

/** What an invite is for. Works signed out too. */
export function useInvitePreview(code: string) {
  // What it says depends on who's asking.
  const userId = useSession((state) => state.userId);
  return useQuery({
    queryKey: ["invite", code, userId],
    queryFn: () =>
      apiRequest("get", "/invites/{code}", { params: { path: { code } } }),
    enabled: code !== "",
    staleTime: 0,
    meta: { persist: false },
  });
}

/** Joins the plan and opens it. */
export function useJoin(code: string, planName: string) {
  return useMutation({
    mutationFn: async () => {
      const wasInApp = hasAccess() && useSession.getState().planId !== null;
      const { plan_id: planId } = await apiRequest(
        "post",
        "/invites/{code}/accept",
        { params: { path: { code } } },
      );
      if (!wasInApp) {
        // The app opens on it, in place of onboarding, the moment the new
        // token lets the user in. Chosen after that, it would open on a plan
        // of their own that's locked first.
        usePendingInvite.setState({ joined: planName });
        choosePlan(planId);
      }
      await joinedPlan();
      return { planId, wasInApp };
    },
    onSuccess: ({ planId, wasInApp }) => {
      forgetInvite();
      if (!wasInApp) return;
      openPlan(planId, `You're in ${planName}.`);
      router.dismissTo("/");
    },
  });
}
