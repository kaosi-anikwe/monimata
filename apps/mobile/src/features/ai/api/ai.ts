// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AiKey, AiProvider } from "@monimata/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiQuery, apiRequest } from "@/lib/api/client";

const aiQuery = apiQuery("/ai");

/** The user's AI key, without the key itself, or null. */
export function useAiKey() {
  return useQuery({ ...aiQuery, select: (ai) => ai.key });
}

/** The API checks a key with its provider before it keeps it. */
export function useSaveAiKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { provider: AiProvider; key: string }) =>
      apiRequest("put", "/ai/key", { body }),
    onSuccess: (key: AiKey) =>
      queryClient.setQueryData(aiQuery.queryKey, { key }),
    // The key isn't kept in memory once it's sent.
    gcTime: 0,
  });
}

export function useRemoveAiKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest("delete", "/ai/key"),
    onSuccess: () => queryClient.setQueryData(aiQuery.queryKey, { key: null }),
  });
}
