// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { PromptLink } from "@/features/onboarding/components/PromptLink";
import { useSignOutWords } from "@/features/transactions/components/SignOutSheet";
import { greeting } from "@/features/plan/greeting";
import { signOut, useCurrentUser } from "@/lib/auth/session";
import { unlock, useAppLock } from "@/lib/lock/appLock";
import { Button, Cover, space } from "@/ui";

import { Backdrop, Mark } from "./CoverMark";

/**
 * Hides the app while it's locked, and asks for the phone's unlock as soon as
 * it is. Mounted once, over everything.
 */
export function AppLockCover() {
  const locked = useAppLock((state) => state.locked);
  const covered = useAppLock((state) => state.covered);
  const asks = useAppLock((state) => state.asks && !state.covered);
  useEffect(() => {
    if (!asks) return;
    Keyboard.dismiss();
    void unlock();
  }, [asks]);

  return (
    <Cover visible={locked || covered} testID="app-lock">
      <Backdrop />
      {locked ? <Locked /> : <Mark />}
    </Cover>
  );
}

/**
 * What's left when the phone's unlock is dismissed: bringing it back, or
 * signing out, which is also how someone else gets to their own account. It
 * asks about that here, since a sheet would open under the cover on iOS.
 */
function Locked() {
  const [leaving, setLeaving] = useState(false);
  const words = useSignOutWords();
  const { data: me } = useCurrentUser();
  if (leaving) {
    return (
      <>
        <Mark title={words.title} detail={words.detail} />
        <View style={styles.actions}>
          <Button
            label="Stay signed in"
            onPress={() => setLeaving(false)}
            testID="app-lock-stay"
          />
          <Button
            label={words.confirm}
            variant="danger"
            onPress={() => void signOut()}
            testID="app-lock-sign-out-confirm"
          />
        </View>
      </>
    );
  }
  return (
    <>
      {me?.first_name ? (
        <Mark
          title={`${greeting()}, ${me.first_name}`}
          detail="MoniMata is locked"
        />
      ) : (
        <Mark title="MoniMata is locked" />
      )}
      <View style={styles.actions}>
        <Button
          label="Unlock"
          onPress={() => void unlock()}
          testID="app-lock-unlock"
        />
        <PromptLink
          prompt="Use another account?"
          link="Sign out"
          onPress={() => setLeaving(true)}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  actions: { alignSelf: "stretch", gap: space[3], marginBottom: space[4] },
});
