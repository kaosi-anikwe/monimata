// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from "react";

import { PromptLink } from "./PromptLink";

/** Wait between "Resend code" taps (the hub allows only a few an hour). */
const RESEND_SECONDS = 30;

/**
 * "Didn't get it? Resend code", after a wait. `send` says whether a new code
 * went, which starts the wait again; it shows its own error when it didn't.
 */
export function ResendCode({ send }: { send: () => Promise<boolean> }) {
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setSending(true);
    if (await send()) setWait(RESEND_SECONDS);
    setSending(false);
  }

  return wait > 0 ? (
    <PromptLink
      prompt="Didn't get it?"
      link={`Resend in 0:${String(wait).padStart(2, "0")}`}
      disabled
    />
  ) : (
    <PromptLink
      prompt="Didn't get it?"
      link={sending ? "Sending…" : "Resend code"}
      disabled={sending}
      onPress={() => void resend()}
    />
  );
}
