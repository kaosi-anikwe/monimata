// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Answers a push's button while the app isn't on screen, on Android. index.js
 * loads this before anything else: the phone may have started the app only
 * for the button, so no screen has restored the session.
 */
import { restoreSession } from "@/lib/auth/session";
import {
  dismissPush,
  isForSignedInUser,
  onPushAnsweredInBackground,
} from "@/lib/notifications/push";

import { confirmFromPush } from "./buttons";

onPushAnsweredInBackground(async (push) => {
  if (push.button !== "confirm") return;
  await restoreSession();
  if (isForSignedInUser(push.data)) await confirmFromPush(push);
  // Sent to someone who has signed out since.
  else await dismissPush(push.id);
});
