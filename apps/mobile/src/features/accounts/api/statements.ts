/**
 * Statements (7k2): sending the PDF a bank gave the user, and following it
 * while MoniMata reads it in the background.
 */
import type { Account } from "@monimata/shared-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useEffect, useRef } from "react";

import { apiKey, apiRequest, uploadFetch } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { waitUntilOnline } from "@/lib/query/online";

/**
 * Lets the user pick a PDF and sends it for this account. Resolves false
 * when they picked nothing.
 */
export function useUploadStatement(accountId: string) {
  const queryClient = useQueryClient();
  const planId = useSession((state) => state.planId) ?? "";
  const send = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      // Expo's File can be sent as it is; the DOM's types don't know it.
      form.append("file", file as unknown as Blob);
      form.append("account_id", accountId);
      return apiRequest("post", "/plans/{plan_id}/uploads/statement", {
        params: { path: { plan_id: planId } },
        body: { file: file.name, account_id: accountId },
        bodySerializer: () => form,
        fetch: uploadFetch,
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: apiKey("/plans/{plan_id}/accounts"),
      }),
  });
  return {
    isSending: send.isPending,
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

/** Brings in what a statement changed once MoniMata has finished reading it. */
export function useStatementRead(account: Account | null) {
  const queryClient = useQueryClient();
  const reading = account?.statement_reading ?? false;
  const was = useRef(reading);
  useEffect(() => {
    if (was.current && !reading) {
      for (const path of [
        "/plans/{plan_id}/budget",
        "/plans/{plan_id}/transactions",
        "/nudges",
      ] as const) {
        void queryClient.invalidateQueries({ queryKey: apiKey(path) });
      }
    }
    was.current = reading;
  }, [reading, queryClient]);
}
