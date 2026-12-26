// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The user's own details, which the auth hub keeps. */
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  changeEmail,
  changePassword,
  deleteMe,
  meQuery,
  requestDeletionCode,
  requestPasswordCode,
  updateMe,
  verifyNewEmail,
} from "@/lib/auth/gateway";
import type { User } from "@/lib/auth/types";

/** The hub answers a change with the user as they are now. */
function useKeepMe() {
  const queryClient = useQueryClient();
  return (user: User) => queryClient.setQueryData(meQuery.queryKey, user);
}

export function useSaveName() {
  return useMutation({ mutationFn: updateMe, onSuccess: useKeepMe() });
}

export function useChangeEmail() {
  return useMutation({ mutationFn: changeEmail });
}

export function useVerifyNewEmail() {
  return useMutation({ mutationFn: verifyNewEmail, onSuccess: useKeepMe() });
}

export function useRequestPasswordCode() {
  return useMutation({ mutationFn: requestPasswordCode });
}

export function useChangePassword() {
  return useMutation({ mutationFn: changePassword });
}

export function useRequestDeletionCode() {
  return useMutation({ mutationFn: requestDeletionCode });
}

/** The account is gone once this succeeds: `signOut("deleted")` comes next. */
export function useDeleteMe() {
  return useMutation({ mutationFn: deleteMe });
}
