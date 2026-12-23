import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useEffectEvent } from "react";

import {
  isForSignedInUser,
  onPushOpened,
  onPushReceived,
  registerDevice,
  type PushData,
} from "@/lib/notifications/push";

import { refreshNudges, useOpenNudge } from "../api/nudges";
import { destinationOf } from "../destination";

/**
 * Pushes while the user is in the app (mount once, in the signed-in
 * layout): gives the API this phone's token, refreshes the bell and the
 * list when a push arrives, and opens what a tapped push is about,
 * marking it read. A push with nowhere of its own to go opens the Nudges
 * page on its tab.
 */
export function useNudgeNotifications(): void {
  const router = useRouter();
  const queryClient = useQueryClient();
  const open = useOpenNudge();
  // The listeners are set once; this always sees the latest router and mutation.
  const openPush = useEffectEvent((data: PushData) => {
    if (!isForSignedInUser(data)) return;
    const kind = data.kind === "update" ? "update" : "nudge";
    if (data.nudge_id) {
      open.mutate({ id: data.nudge_id, kind, is_opened: false });
    }
    router.navigate(
      destinationOf(data.screen, {
        categoryId: data.category_id,
        accountId: data.account_id,
        transactionId: data.transaction_id,
      }) ?? {
        pathname: "/nudges",
        params: { tab: kind },
      },
    );
  });

  useEffect(() => {
    registerDevice().catch(() => {});
  }, []);

  useEffect(() => {
    const received = onPushReceived((data) => {
      if (isForSignedInUser(data)) void refreshNudges(queryClient);
    });
    const opened = onPushOpened(openPush);
    return () => {
      received();
      opened();
    };
  }, [queryClient]);
}
