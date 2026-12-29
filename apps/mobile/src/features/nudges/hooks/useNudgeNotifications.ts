// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { Platform } from "react-native";

import { currentMonth } from "@/features/plan/month";
import { selectMonth } from "@/features/plan/store";
import { openPlan } from "@/features/plan/switching";
import {
  dismissPush,
  isForSignedInUser,
  onPushAnswered,
  onPushReceived,
  registerDevice,
  type AnsweredPush,
} from "@/lib/notifications/push";
import { usePlans } from "@/lib/plan/plans";
import { useAmountsHidden } from "@/lib/preferences/amounts";

import { refreshNudges, useOpenNudge } from "../api/nudges";
import { buttonDestination, confirmFromPush } from "../buttons";
import { destinationOf, heldKeyOf, isInItsPlan } from "../destination";

/**
 * Pushes while the user is in the app (mount once, in the signed-in
 * layout): gives the API this phone's token and whether it hides amounts,
 * refreshes the bell and the list when a push arrives, and opens what a tapped
 * push is about, in its plan, marking it read, or does what its button says. A
 * push with nowhere of its own to go opens the Nudges page on its tab.
 */
export function useNudgeNotifications(): void {
  const router = useRouter();
  const queryClient = useQueryClient();
  const open = useOpenNudge();
  // Names the plan a push opens.
  usePlans();
  // The listeners are set once; this always sees the latest router and mutation.
  const openPush = useEffectEvent((push: AnsweredPush) => {
    const { data, button } = push;
    if (!isForSignedInUser(data)) return;
    if (button === "confirm") {
      // It leaves the user where they are. On an iPhone it's sent already
      // (`modules/ios-pushes`), and the API says what changed.
      if (Platform.OS === "android") void confirmFromPush(push);
      return;
    }
    // What was open belongs to the plan the user was in.
    if (isInItsPlan(data.screen) && openPlan(data.plan_id)) {
      router.dismissTo("/");
    }
    if (button && data.transaction_id) {
      void dismissPush(push.id);
      // Money to assign is this month's.
      if (button === "assign") selectMonth(currentMonth());
      router.navigate(buttonDestination(button, data.transaction_id));
      return;
    }
    const kind = data.kind === "update" ? "update" : "nudge";
    if (data.nudge_id) {
      open.mutate({ id: data.nudge_id, kind, is_opened: false });
    }
    router.navigate(
      destinationOf(data.screen, {
        categoryId: data.category_id,
        accountId: data.account_id,
        transactionId: data.transaction_id,
        planId: data.plan_id,
        inviteCode: data.invite_code,
        heldKey: heldKeyOf(data.trigger_type, data.held_key),
      }) ?? {
        pathname: "/nudges",
        params: { tab: kind },
      },
    );
  });

  useEffect(() => {
    // Pushes hide amounts when the app does, so a change that didn't reach
    // the API goes again once the phone is online.
    let told = false;
    const tell = () => {
      told = false;
      registerDevice().then(
        () => (told = true),
        () => {},
      );
    };
    tell();
    const onHide = useAmountsHidden.subscribe(tell);
    const onOnline = onlineManager.subscribe((online) => {
      if (online && !told) tell();
    });
    return () => {
      onHide();
      onOnline();
    };
  }, []);

  useEffect(() => {
    const received = onPushReceived((data) => {
      if (isForSignedInUser(data)) void refreshNudges(queryClient);
    });
    const opened = onPushAnswered(openPush);
    return () => {
      received();
      opened();
    };
  }, [queryClient]);
}
