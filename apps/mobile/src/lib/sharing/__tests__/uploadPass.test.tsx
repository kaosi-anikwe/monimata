// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The pass the phone keeps for files shared from other apps. */
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { useSession } from "@/lib/auth/session";
import { createQueryClient } from "@/lib/query/queryClient";
import { api, API_URL, startMswServer, server } from "@/test/server";

import { setUpSharing, useUploadPass } from "../uploadPass";

const mockKeep = jest.fn();
const mockForget = jest.fn();
jest.mock("../native", () => ({
  sharing: {
    keepPass: (...args: unknown[]) => mockKeep(...args),
    forgetPass: () => mockForget(),
  },
}));

const UNTIL = "2027-03-26T10:00:00Z";
let made = 0;
/** The API's answer waits for this. */
let hold: Promise<void>;

startMswServer();
beforeAll(() => setUpSharing());
beforeEach(async () => {
  made = 0;
  hold = Promise.resolve();
  server.use(
    api.post("/shared-files/pass", async ({ response }) => {
      made += 1;
      const pass = `pass-${made}`;
      await hold;
      return response(200).json({ upload_pass: pass, until: UNTIL });
    }),
  );
  await signedInAs("ada");
  jest.clearAllMocks();
});
async function signedInAs(userId: string | null) {
  await act(async () =>
    useSession.setState({
      status: userId ? "signedIn" : "signedOut",
      userId,
    }),
  );
}

function openApp() {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useUploadPass(), { wrapper });
}

it("gets a new one each time the app opens", async () => {
  (await openApp()).unmount();
  await waitFor(() =>
    expect(mockKeep).toHaveBeenLastCalledWith(
      `${API_URL}/shared-files`,
      "pass-1",
      Date.parse(UNTIL),
    ),
  );
  await openApp();
  await waitFor(() => expect(mockKeep).toHaveBeenCalledTimes(2));
  // The last one goes on working until then.
  expect(mockForget).not.toHaveBeenCalled();
});

it("is forgotten at sign-out, and when someone else signs in", async () => {
  await signedInAs(null);
  expect(mockForget).toHaveBeenCalledTimes(1);
  await signedInAs("bayo");
  expect(mockForget).toHaveBeenCalledTimes(1);
  await signedInAs("ada");
  expect(mockForget).toHaveBeenCalledTimes(2);
});

it("isn't kept when it comes after they signed out", async () => {
  let answer = () => {};
  hold = new Promise((resolve) => (answer = resolve));
  await openApp();
  await waitFor(() => expect(made).toBe(1));
  await signedInAs(null);
  answer();
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(mockKeep).not.toHaveBeenCalled();
});
