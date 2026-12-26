// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The pass that sends files shared from other apps, with the app closed. */
import { useQuery } from "@tanstack/react-query";

import { apiRequest } from "../api/client";
import { useSession } from "../auth/session";
import { apiUrl } from "../config";
import { sharing } from "./native";

const DAY = 24 * 60 * 60 * 1000;

let setUp = false;

/** Call once at start-up: what's shared is only ever the signed-in user's. */
export function setUpSharing(): void {
  if (setUp) return;
  setUp = true;
  useSession.subscribe(({ status, userId }, before) => {
    const someoneElse = before.userId !== null && before.userId !== userId;
    if (status === "signedOut" || someoneElse) sharing?.forgetPass();
  });
}

/**
 * Gives the phone a new pass each time the app opens, and once a day while it
 * stays open, so one lasts as long as the sign-in does.
 */
export function useUploadPass(): void {
  const userId = useSession((state) => state.userId);
  useQuery({
    queryKey: ["device", "upload-pass", userId],
    queryFn: async () => {
      const { upload_pass, until } = await apiRequest(
        "post",
        "/shared-files/pass",
      );
      // Signing out in the meantime has taken the last one away.
      if (useSession.getState().userId !== userId) return null;
      sharing?.keepPass(
        `${apiUrl}/shared-files`,
        upload_pass,
        Date.parse(until),
      );
      return until;
    },
    enabled: sharing !== null && userId !== null,
    staleTime: DAY,
    meta: { persist: false },
  });
}
