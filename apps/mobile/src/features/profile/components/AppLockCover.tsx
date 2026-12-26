// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { PromptLink } from "@/features/onboarding/components/PromptLink";
import { LOGO_ASPECT, Logo } from "@/features/onboarding/stage/vectors";
import { useSignOutWords } from "@/features/transactions/components/SignOutSheet";
import { greeting } from "@/features/plan/greeting";
import { signOut, useCurrentUser } from "@/lib/auth/session";
import { unlock, useAppLock } from "@/lib/lock/appLock";
import { Button, Cover, Text, space, useTheme } from "@/ui";

const LOGO_WIDTH = 120;
const GLOW = 360;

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

/** The launch screen's green, which the app opens from. */
function Backdrop() {
  const { welcome } = useTheme().colors.onboarding;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          experimental_backgroundImage: `linear-gradient(180deg, ${welcome[0]} 0%, ${welcome[1]} 100%)`,
        },
      ]}
    />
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

/** The logo in a soft glow, and what the screen says. */
function Mark({ title, detail }: { title?: string; detail?: string }) {
  const { glow } = useTheme().colors.onboarding;
  return (
    <View style={styles.middle}>
      <View>
        <View
          style={[
            styles.glow,
            {
              experimental_backgroundImage: `radial-gradient(circle closest-side, ${glow[0]} 0%, ${glow[1]} 100%)`,
            },
          ]}
        />
        <Logo width={LOGO_WIDTH} height={LOGO_WIDTH / LOGO_ASPECT} />
      </View>
      {title ? (
        <View style={styles.words}>
          <Text
            variant="titleLargeEmphasized"
            accessibilityRole="header"
            style={styles.center}
          >
            {title}
          </Text>
          {/* Not grey, which is too faint on the green. */}
          {detail ? <Text style={styles.center}>{detail}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[6],
  },
  glow: {
    position: "absolute",
    width: GLOW,
    height: GLOW,
    left: (LOGO_WIDTH - GLOW) / 2,
    top: (LOGO_WIDTH / LOGO_ASPECT - GLOW) / 2,
  },
  words: { gap: space[2] },
  center: { textAlign: "center" },
  actions: { alignSelf: "stretch", gap: space[3], marginBottom: space[4] },
});
