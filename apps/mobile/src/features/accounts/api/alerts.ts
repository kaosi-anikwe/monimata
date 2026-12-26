// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Bank alerts (7k): the user's Forwarding Address, the Gmail filter file, and
 * alerts MoniMata couldn't place on an account.
 */
import type { HeldAlertGroup } from "@monimata/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { refreshReports } from "@/lib/api/reports";

/** Where the user's bank alerts are forwarded to, and whether Gmail asked. */
export function useForwarding() {
  return useQuery({
    ...apiQuery("/alerts/forwarding", {}),
    staleTime: 60 * 1000,
  });
}

/** Alerts waiting for an account, one group per bank and account. */
export function useHeldAlerts() {
  return useQuery(apiQuery("/alerts/held", {}));
}

function refreshAfterHeld(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    refreshReports(queryClient),
    ...(
      [
        "/alerts/held",
        "/plans/{plan_id}/accounts",
        "/plans/{plan_id}/budget",
        "/plans/{plan_id}/transactions",
      ] as const
    ).map((path) => queryClient.invalidateQueries({ queryKey: apiKey(path) })),
  ]);
}

/** Puts a group that could be two accounts on the one the user picks. */
export function useAssignHeld() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, accountId }: { key: string; accountId: string }) =>
      apiRequest("post", "/alerts/held/assign", {
        body: { key, account_id: accountId },
      }),
    onSuccess: () => refreshAfterHeld(queryClient),
  });
}

/** Forgets a group of held alerts. */
export function useForgetHeld() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (group: HeldAlertGroup) =>
      apiRequest("delete", "/alerts/held", {
        params: { query: { key: group.key } },
      }),
    onMutate: (group) => {
      queryClient.setQueryData<HeldAlertGroup[]>(
        apiQuery("/alerts/held", {}).queryKey,
        (list) => list?.filter((g) => g.key !== group.key),
      );
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: apiKey("/alerts/held") }),
  });
}

export const FILTER_FILE = "monimata-gmail-filter.xml";

/**
 * Fetches the Gmail filter for the chosen banks, saves it, and opens the
 * share sheet so the user can keep it where Gmail's import can find it.
 */
export function useSaveFilterFile() {
  return useMutation({
    mutationFn: async (bankSlugs: string[]) => {
      const xml = (await apiRequest("get", "/accounts/gmail-filter", {
        params: { query: { bank_slugs: bankSlugs } },
        parseAs: "text",
      })) as unknown as string;
      const file = new File(Paths.cache, FILTER_FILE);
      file.create({ overwrite: true });
      file.write(xml);
      await Sharing.shareAsync(file.uri, {
        mimeType: "application/xml",
        dialogTitle: "Save your Gmail filter",
        UTI: "public.xml",
      });
    },
  });
}
