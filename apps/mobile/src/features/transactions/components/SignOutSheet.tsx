// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { signOut } from "@/lib/auth/session";
import { Button, Sheet } from "@/ui";

import { useWaiting } from "../waiting";

/**
 * Signs out from a button that says so, asking first only when transactions
 * are still waiting to be sent: signing out erases them. Returns the function
 * to call from the button. A row among others always opens the sheet instead,
 * since it's easy to tap by mistake.
 */
export function useSignOut(ask: () => void): () => void {
  const waiting = useWaiting((state) => state.items.length);
  return () => {
    if (waiting > 0) ask();
    else void signOut();
  };
}

/** What to ask before signing out, with what it would lose. */
export function useSignOutWords() {
  const count = useWaiting((state) => state.items.length);
  if (count === 0) {
    return {
      title: "Sign out?",
      detail:
        "Your plan is safe in your account. This phone stops getting your notifications until you sign in again.",
      confirm: "Sign out",
    };
  }
  const one = count === 1;
  return {
    title: `Lose ${one ? "a transaction" : `${count} transactions`}?`,
    detail: `${one ? "It was" : "They were"} added without a connection and ${one ? "hasn't" : "haven't"} been sent to MoniMata. Signing out deletes ${one ? "it" : "them"} from this phone.`,
    confirm: "Sign out anyway",
  };
}

/** Asks before signing out, and says what it would lose. */
export function SignOutSheet({
  isPresented,
  onDismiss,
}: {
  isPresented: boolean;
  onDismiss: () => void;
}) {
  const { title, detail, confirm } = useSignOutWords();
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={title}
      subtitle={detail}
      footer={
        <>
          <Button
            label="Stay signed in"
            onPress={onDismiss}
            testID="sign-out-stay"
          />
          <Button
            label={confirm}
            variant="danger"
            onPress={() => {
              onDismiss();
              void signOut();
            }}
            testID="sign-out-confirm"
          />
        </>
      }
      testID="sign-out-sheet"
    />
  );
}
