// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What a push does while the app isn't on screen: its button is answered, on
 * Android, and the widgets show what it brought. index.js loads this before
 * anything else: the phone may have started the app only for the push, so no
 * screen has restored the session.
 */
import { refreshWidgets } from "@/features/widgets/update";
import { restoreSession } from "@/lib/auth/session";
import {
  dismissPush,
  isForSignedInUser,
  onPushInBackground,
} from "@/lib/notifications/push";

import { confirmFromPush } from "./buttons";

onPushInBackground({
  onArrived: refreshWidgets,
  onAnswered: async (push) => {
    if (push.button !== "confirm") return;
    await restoreSession();
    if (isForSignedInUser(push.data)) await confirmFromPush(push);
    // Sent to someone who has signed out since.
    else await dismissPush(push.id);
    await refreshWidgets();
  },
});
