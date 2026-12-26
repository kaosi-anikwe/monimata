// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { requireOptionalNativeModule } from "expo";

/**
 * `modules/sharing`: MoniMata in the phone's share sheet. Its own code sends
 * what's shared, so the user stays in the app they shared from. It needs a pass
 * from the API, since only JavaScript has the sign-in and it isn't running then.
 * Null in builds from before it.
 */
export const sharing = requireOptionalNativeModule<{
  /** `until` is when the pass stops working, in milliseconds. */
  keepPass: (address: string, pass: string, until: number) => void;
  forgetPass: () => void;
}>("SharedFiles");
