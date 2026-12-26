// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Statements (7k2): sending the PDF a bank gave the user, and following it
 * while MoniMata reads it in the background.
 */
import type { Account, Nudge } from "@monimata/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useEffect, useState } from "react";

import { useOpenNudge } from "@/features/nudges/api/nudges";

import { apiKey, apiRequest, patientFetch } from "@/lib/api/client";
import { refreshReports } from "@/lib/api/reports";
import { useSession } from "@/lib/auth/session";
import { useShownOnScreen } from "@/lib/notifications/push";
import { waitUntilOnline } from "@/lib/query/online";

/**
 * Lets the user pick a PDF and sends it for this account, or for the one it
 * says it's about. Resolves false when they picked nothing.
 */
export function useUploadStatement(accountId?: string) {
  const queryClient = useQueryClient();
  const planId = useSession((state) => state.planId) ?? "";
  const send = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      // Expo's File can be sent as it is; the DOM's types don't know it.
      form.append("file", file as unknown as Blob);
      if (accountId) form.append("account_id", accountId);
      return apiRequest("post", "/plans/{plan_id}/uploads/statement", {
        params: { path: { plan_id: planId } },
        body: { file: file.name, account_id: accountId },
        bodySerializer: () => form,
        fetch: patientFetch,
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: apiKey("/plans/{plan_id}/accounts"),
      }),
  });
  return {
    isSending: send.isPending,
    isSent: send.isSuccess,
    /** The account it's for, once it's sent. */
    sentTo: send.data?.account_id ?? null,
    pickAndSend: async () => {
      const picked = await File.pickFileAsync({
        mimeTypes: ["application/pdf"],
      });
      if (picked.canceled) return false;
      await waitUntilOnline();
      await send.mutateAsync(picked.result);
      return true;
    },
  };
}

/** An Update older than this is from an earlier statement. */
const JUST_NOW_MS = 30 * 60 * 1000;

/**
 * Follows a statement while MoniMata has it, on its way (`sending`) or being
 * read. Once it's done, brings in what it changed and gives the Update that
 * says how it went, for the screen to show. The Update then counts as read,
 * and its push doesn't show over a screen that says the same.
 */
export function useStatementRead(
  account: Account | null,
  { isSending, isSent }: { isSending: boolean; isSent: boolean },
): Nudge | null {
  const queryClient = useQueryClient();
  const { mutate: open } = useOpenNudge();
  const reading = account?.statement_reading ?? false;
  const [before, setBefore] = useState({ isSending, reading });
  // Counts the statements read since the screen opened.
  const [round, setRound] = useState(0);
  if (before.isSending !== isSending || before.reading !== reading) {
    setBefore({ isSending, reading });
    // A short one can be done before the account ever says it's being read.
    const read = before.reading || (before.isSending && !isSending && isSent);
    if (read && !reading) setRound(round + 1);
  }
  const busy = isSending || reading;
  const accountId = account?.id ?? "";
  useShownOnScreen(
    (push) =>
      isAboutStatement(push.trigger_type) && push.account_id === accountId,
  );

  useEffect(() => {
    if (!round) return;
    for (const path of [
      "/plans/{plan_id}/budget",
      "/plans/{plan_id}/transactions",
    ] as const) {
      void queryClient.invalidateQueries({ queryKey: apiKey(path) });
    }
    void refreshReports(queryClient);
  }, [round, queryClient]);

  const { data: update = null } = useQuery({
    queryKey: ["statement-result", accountId, round],
    queryFn: async ({ signal }) => {
      const { nudges } = await apiRequest("get", "/nudges", {
        params: { query: { kind: "update", limit: 20 } },
        signal,
      });
      const newest = nudges.find(
        ({ trigger_type, context }) =>
          isAboutStatement(trigger_type) &&
          !!context &&
          "account_id" in context &&
          context.account_id === accountId,
      );
      return newest &&
        Date.now() - new Date(newest.created_at).getTime() < JUST_NOW_MS
        ? newest
        : null;
    },
    enabled: round > 0 && !busy,
    staleTime: Infinity,
    meta: { persist: false },
  });
  const result = busy ? null : update;

  useEffect(() => {
    if (result) open(result);
  }, [result, open]);
  return result;
}

function isAboutStatement(trigger: string | undefined): boolean {
  return trigger === "statement_processed" || trigger === "statement_failed";
}
