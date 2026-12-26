// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  Nudge,
  NudgeKind,
  NudgeListResponse,
  NudgeSettings,
  NudgeSettingsUpdate,
  UnreadCounts,
} from "@monimata/shared-types";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";

import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";

const PAGE_SIZE = 30;

type Pages = InfiniteData<NudgeListResponse, string | null>;

/** Every list's key starts here; `nudgeList(kind)` is one tab's. */
const LISTS = ["nudges", "list"] as const;
export const nudgeListKey = (kind: NudgeKind) => [...LISTS, kind] as const;
export const unreadQuery = apiQuery("/nudges/unread");
/** Unread nudges about categories: category detail's and Spotlight's. */
const ABOUT = ["nudges", "about"] as const;
/** A transaction's Nudges, read or not: transaction detail's. */
const OF_TRANSACTION = ["nudges", "transaction"] as const;
export const settingsQuery = apiQuery("/nudges/settings");

function useSignedIn() {
  return useSession((state) => state.status === "signedIn");
}

/** One tab of the Nudges page, newest first, a page at a time. */
export function useNudgeList(kind: NudgeKind) {
  return useInfiniteQuery({
    queryKey: nudgeListKey(kind),
    queryFn: ({ pageParam, signal }) =>
      apiRequest("get", "/nudges", {
        params: {
          query: {
            kind,
            limit: PAGE_SIZE,
            ...(pageParam ? { cursor: pageParam } : {}),
          },
        },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor ?? null,
    enabled: useSignedIn(),
  });
}

/**
 * Unread nudges about one category (category detail), or about any of a
 * plan's categories (Spotlight's Needs attention), newest first.
 */
export function useCategoryNudges(
  about: { categoryId: string } | { planId: string },
) {
  const categoryId = "categoryId" in about ? about.categoryId : undefined;
  const planId = "planId" in about ? about.planId : undefined;
  return useQuery({
    queryKey: [...ABOUT, categoryId ?? null, planId ?? null],
    queryFn: ({ signal }) =>
      apiRequest("get", "/nudges", {
        params: {
          query: {
            kind: "nudge",
            unread: true,
            limit: PAGE_SIZE,
            ...(categoryId ? { category_id: categoryId } : {}),
            ...(planId ? { plan_id: planId } : {}),
          },
        },
        signal,
      }).then((page) => page.nudges),
    enabled: useSignedIn() && Boolean(categoryId ?? planId),
  });
}

/** The Nudges a transaction set off, newest first. */
export function useTransactionNudges(transactionId: string) {
  return useQuery({
    queryKey: [...OF_TRANSACTION, transactionId],
    queryFn: ({ signal }) =>
      apiRequest("get", "/nudges", {
        params: {
          query: {
            kind: "nudge",
            transaction_id: transactionId,
            limit: PAGE_SIZE,
          },
        },
        signal,
      }).then((page) => page.nudges),
    enabled: useSignedIn() && transactionId !== "",
  });
}

/** How many of each kind are unread: the bell's dot and the tab counts. */
export function useUnreadCounts() {
  return useQuery({ ...unreadQuery, enabled: useSignedIn() });
}

/** Everything on the page and the bell, read again (a push arrived, the app came back). */
export function refreshNudges(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: LISTS }),
    queryClient.invalidateQueries({ queryKey: ABOUT }),
    queryClient.invalidateQueries({ queryKey: OF_TRANSACTION }),
    queryClient.invalidateQueries({ queryKey: apiKey("/nudges/unread") }),
  ]).then(() => undefined);
}

/** Changes each cached row with `change`; null removes it. */
function editRows(
  queryClient: QueryClient,
  change: (nudge: Nudge) => Nudge | null,
) {
  queryClient.setQueriesData<Pages>({ queryKey: LISTS }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            nudges: page.nudges.flatMap((nudge) => {
              const next = change(nudge);
              return next ? [next] : [];
            }),
          })),
        }
      : data,
  );
}

function lowerUnread(queryClient: QueryClient, kind: NudgeKind, by = 1) {
  const key = kind === "nudge" ? "nudges" : "updates";
  queryClient.setQueryData<UnreadCounts>(unreadQuery.queryKey, (counts) =>
    counts
      ? {
          ...counts,
          [key]: by === Infinity ? 0 : Math.max(0, counts[key] - by),
        }
      : counts,
  );
}

/** Undoes an optimistic change by reading the server's state again. */
function settle(queryClient: QueryClient) {
  return () => refreshNudges(queryClient);
}

/** Marks a nudge read (the user opened it, here or from its push). */
export function useOpenNudge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nudge: Pick<Nudge, "id" | "kind" | "is_opened">) =>
      apiRequest("post", "/nudges/{nudge_id}/open", {
        params: { path: { nudge_id: nudge.id } },
      }),
    onMutate: (nudge) => {
      if (nudge.is_opened) return;
      editRows(queryClient, (row) =>
        row.id === nudge.id ? { ...row, is_opened: true } : row,
      );
      queryClient.setQueriesData<Nudge[]>({ queryKey: ABOUT }, (rows) =>
        rows?.filter((row) => row.id !== nudge.id),
      );
      queryClient.setQueriesData<Nudge[]>(
        { queryKey: OF_TRANSACTION },
        (rows) =>
          rows?.map((row) =>
            row.id === nudge.id ? { ...row, is_opened: true } : row,
          ),
      );
      lowerUnread(queryClient, nudge.kind);
    },
    onError: settle(queryClient),
  });
}

/** Takes a nudge off the list for good (a full swipe, no undo). */
export function useDismissNudge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nudge: Nudge) =>
      apiRequest("post", "/nudges/{nudge_id}/dismiss", {
        params: { path: { nudge_id: nudge.id } },
      }),
    onMutate: (nudge) => {
      editRows(queryClient, (row) => (row.id === nudge.id ? null : row));
      if (!nudge.is_opened) lowerUnread(queryClient, nudge.kind);
    },
    onError: settle(queryClient),
  });
}

/** Marks every nudge of one kind read. */
export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (kind: NudgeKind) =>
      apiRequest("post", "/nudges/mark-all-read", {
        params: { query: { kind } },
      }),
    onMutate: (kind) => {
      editRows(queryClient, (row) =>
        row.kind === kind ? { ...row, is_opened: true } : row,
      );
      lowerUnread(queryClient, kind, Infinity);
    },
    onError: settle(queryClient),
  });
}

export function useNudgeSettings() {
  return useQuery({ ...settingsQuery, enabled: useSignedIn() });
}

/** Saves one setting; the form shows it changed at once. */
export function useUpdateNudgeSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: NudgeSettingsUpdate) =>
      apiRequest("patch", "/nudges/settings", { body: change }),
    onMutate: (change) => {
      const previous = queryClient.getQueryData<NudgeSettings>(
        settingsQuery.queryKey,
      );
      if (previous) {
        const next = { ...previous };
        for (const [key, value] of Object.entries(change)) {
          if (value !== null && value !== undefined) {
            (next as Record<string, unknown>)[key] = value;
          }
        }
        queryClient.setQueryData(settingsQuery.queryKey, next);
      }
      return { previous };
    },
    onError: (_error, _change, context) => {
      if (context?.previous) {
        queryClient.setQueryData(settingsQuery.queryKey, context.previous);
      }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsQuery.queryKey, saved);
    },
  });
}
