import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";

import { restoreSession } from "./auth/session";
import { connectQueryManagers } from "./query/managers";
import { queryClient } from "./query/queryClient";

/** Server data and the session, for the whole app. Mount once at the root. */
export function DataProvider({ children }: { children: ReactNode }) {
  useEffect(() => connectQueryManagers(), []);
  useEffect(() => {
    void restoreSession();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
