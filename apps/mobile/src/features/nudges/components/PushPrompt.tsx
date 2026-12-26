// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from "react";

import { askForPush, pushPermission } from "@/lib/notifications/push";
import { deviceStorage } from "@/lib/storage/storage";
import { Button, Sheet } from "@/ui";

/** Device store key: the phone has seen the prompt (once per phone). */
export const PROMPTED_KEY = "push.prompted";
/** Lets the Plan settle (and the launch curtain lift) before the sheet rises. */
const DELAY_MS = 1200;

/**
 * Before the phone's own permission prompt, which it shows only once,
 * our sheet says what pushes are for. It comes up on the first Plan opened
 * on this phone while the phone can still show its own prompt. "Not now" leaves
 * it off; Notifications settings can turn it on later.
 */
export function PushPrompt({ delayMs = DELAY_MS }: { delayMs?: number }) {
  const [shown, setShown] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (deviceStorage().getBoolean(PROMPTED_KEY)) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      pushPermission()
        .then(({ status, canAskAgain }) => {
          if (cancelled) return;
          // Android 13+ reports a permission it hasn't asked for yet as
          // "denied" that can still be asked; iOS as "undetermined".
          if (status !== "granted" && canAskAgain) setShown(true);
          // Allowed already, or only the phone's settings can change it.
          else deviceStorage().set(PROMPTED_KEY, true);
        })
        .catch(() => {});
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [delayMs]);

  const close = () => {
    deviceStorage().set(PROMPTED_KEY, true);
    setShown(false);
  };

  return (
    <Sheet
      isPresented={shown}
      onDismiss={close}
      title="Know when your money needs you"
      subtitle="MoniMata tells you where each payment was filed as it comes in, and gives you a nudge when a category is running low or a target falls behind. Nothing during your quiet hours."
      footer={
        <>
          <Button
            label="Allow notifications"
            size="lg"
            loading={asking}
            onPress={async () => {
              setAsking(true);
              await askForPush().catch(() => false);
              setAsking(false);
              close();
            }}
            testID="push-prompt-allow"
          />
          <Button
            label="Not now"
            variant="secondary"
            size="lg"
            onPress={close}
            testID="push-prompt-later"
          />
        </>
      }
      testID="push-prompt"
    />
  );
}
