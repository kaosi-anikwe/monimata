// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A sign-in that went through says so before the page moves on. The
 * button shows a tick and the phone gives a success tap, held long enough
 * to see; the next page then says who's signed in.
 */
import { successFeedback } from "@/ui";

import { loadOffer } from "./api/offerings";
import { useOnboarding } from "./store";

/** How long the tick shows before the next page. */
export const CONFIRM_MS = 600;

export async function confirmSuccess(): Promise<void> {
  successFeedback();
  await new Promise((resolve) => setTimeout(resolve, CONFIRM_MS));
}

/**
 * Runs a sign-in with onboarding held on screen, so its confirmation shows
 * even when the account could open the app at once. `afterSignIn` lets go;
 * so does a sign-in that fails or is cancelled (no result).
 */
export async function holdingOnboarding<T>(
  signIn: () => Promise<T>,
): Promise<T> {
  useOnboarding.setState({ holding: true });
  try {
    const result = await signIn();
    if (result == null) useOnboarding.setState({ holding: false });
    else loadOffer();
    return result;
  } catch (error) {
    useOnboarding.setState({ holding: false });
    throw error;
  }
}
