import { signOut } from "@/lib/auth/session";
import { Button, Sheet } from "@/ui";

import { useWaiting } from "../waiting";

/**
 * Signs out, asking first when transactions are still waiting to be sent:
 * signing out erases them. Returns the function to call from the button.
 */
export function useSignOut(ask: () => void): () => void {
  const waiting = useWaiting((state) => state.items.length);
  return () => {
    if (waiting > 0) ask();
    else void signOut();
  };
}

/** What signing out would lose. */
export function SignOutSheet({
  isPresented,
  onDismiss,
}: {
  isPresented: boolean;
  onDismiss: () => void;
}) {
  const count = useWaiting((state) => state.items.length);
  const one = count === 1;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Lose ${one ? "a transaction" : `${count} transactions`}?`}
      subtitle={`${one ? "It was" : "They were"} added without a connection and ${one ? "hasn't" : "haven't"} been sent to MoniMata. Signing out deletes ${one ? "it" : "them"} from this phone.`}
      footer={
        <>
          <Button
            label="Stay signed in"
            onPress={onDismiss}
            testID="sign-out-stay"
          />
          <Button
            label="Sign out anyway"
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
