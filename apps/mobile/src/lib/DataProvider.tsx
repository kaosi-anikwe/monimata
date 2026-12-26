// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";

import { restoreSession } from "./auth/session";
import { setUpNotifications } from "./notifications/push";
import { connectQueryManagers } from "./query/managers";
import { queryClient } from "./query/queryClient";
import { setUpSharing } from "./sharing/uploadPass";

/** Server data and the session, for the whole app. Mount once at the root. */
export function DataProvider({ children }: { children: ReactNode }) {
  useEffect(() => connectQueryManagers(), []);
  useEffect(() => setUpNotifications(), []);
  useEffect(() => setUpSharing(), []);
  useEffect(() => {
    void restoreSession();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
