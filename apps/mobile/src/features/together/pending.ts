/**
 * An invite its reader said yes to before they were signed in. It's kept on
 * the phone while they sign up or in, which can take the app being closed to
 * read a code, and opens again once they have.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import { create } from "zustand";

import { useSession } from "@/lib/auth/session";
import { deviceStorage } from "@/lib/storage/storage";

const KEY = "invite.code";

type Pending = {
  code: string | null;
  /** The plan just joined from onboarding, for the app to open with. */
  joined: string | null;
};

export const usePendingInvite = create<Pending>()(() => ({
  code: deviceStorage().getString(KEY) ?? null,
  joined: null,
}));

export function keepInvite(code: string): void {
  deviceStorage().set(KEY, code);
  usePendingInvite.setState({ code });
}

export function forgetInvite(): void {
  deviceStorage().remove(KEY);
  usePendingInvite.setState({ code: null });
}

/**
 * Opens the kept invite once its reader is signed in, over whatever would have
 * come next: the questionnaire and the paywall are for those with a plan of
 * their own to make. Mount once, at the root; `ready` is when a page may open.
 */
export function useOpenPendingInvite(ready: boolean): void {
  const code = usePendingInvite((state) => state.code);
  const signedIn = useSession((state) => state.status === "signedIn");
  const open = ready && signedIn ? code : null;
  useEffect(() => {
    if (open) router.navigate({ pathname: "/join", params: { code: open } });
  }, [open]);
}
