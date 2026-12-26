/** The user's own details, which the auth hub keeps. */
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  changeEmail,
  changePassword,
  meQuery,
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
