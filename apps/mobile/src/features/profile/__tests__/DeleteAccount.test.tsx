// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Deleting the account: what the page offers first, the code that confirms
 * it, and what's left on the phone and on screen afterwards.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";
import { http, HttpResponse } from "msw";

import { useSession } from "@/lib/auth/session";
import { getAccessToken, saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import { ada, CHANGE_CODE, createAuthHub, type AuthHub } from "@/test/authHub";
import { resetRouter, router } from "@/test/router";
import {
  api,
  AUTH_URL,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { DeleteAccountScreen } from "../screens/DeleteAccountScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn(async () => {}) }));

startMswServer();

let hub: AuthHub;

beforeEach(async () => {
  jest.clearAllMocks();
  resetRouter();
  queryClient.clear();
  hub = createAuthHub();
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
    endedBecause: null,
  });
  await saveAccessToken(hub.issueTokens(ada.id).access_token);
  server.use(
    ...hub.handlers,
    api.get("/plans/{plan_id}/export", ({ response }) =>
      response.untyped(HttpResponse.text("Date,Amount\n")),
    ),
  );
});

afterEach(() => settleQueries(queryClient));

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <DeleteAccountScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await screen.findByTestId(`delete-account-export-${PLAN_ID}`);
  await screen.findByText(/send a code to ada@example.com/);
}

const press = async (id: string) =>
  fireEvent.press(await screen.findByTestId(id));

async function enterCode(code: string) {
  await press("delete-account-send");
  await fireEvent.changeText(
    await screen.findByTestId("delete-account-code"),
    code,
  );
  await press("delete-account-confirm");
}

test("deletes the account with the emailed code, and erases the phone", async () => {
  userStorage(ada.id).set("something", "of Ada's");
  await show();
  await fireEvent.press(
    screen.getByRole("menuitem", { name: "It costs too much" }),
  );
  await enterCode(CHANGE_CODE);

  expect(await screen.findByText("Your account is deleted")).toBeTruthy();
  expect(hub.left).toEqual([{ userId: ada.id, reason: "too_expensive" }]);
  expect(useSession.getState()).toMatchObject({
    status: "signedOut",
    userId: null,
    planId: null,
  });
  await waitFor(async () => expect(await getAccessToken()).toBeNull());
  expect(userStorage(ada.id).getString("something")).toBeUndefined();
  // The hub has nothing left to sign out of.
  expect(hub.calls.logout).toEqual([]);

  await press("account-deleted-done");
  expect(useSession.getState().endedBecause).toBeNull();
});

test("the reason is optional", async () => {
  await show();
  expect(
    screen.getByLabelText("Why are you leaving?, Rather not say"),
  ).toBeTruthy();
  await enterCode(CHANGE_CODE);
  await screen.findByText("Your account is deleted");
  expect(hub.left).toEqual([{ userId: ada.id, reason: null }]);
});

test("a wrong code deletes nothing", async () => {
  await show();
  await enterCode("000000");
  expect(await screen.findByText(/That code is wrong/)).toBeTruthy();
  expect(hub.left).toEqual([]);
  expect(useSession.getState().status).toBe("signedIn");
});

test("a deletion the server couldn't finish can be tried again", async () => {
  server.use(
    http.post(
      `${AUTH_URL}/auth/me/delete`,
      () => HttpResponse.json({ detail: "Couldn't finish" }, { status: 503 }),
      { once: true },
    ),
  );
  await show();
  await enterCode(CHANGE_CODE);
  expect(await screen.findByText(/Couldn.t finish/)).toBeTruthy();
  expect(useSession.getState().status).toBe("signedIn");
  await press("delete-account-confirm");
  expect(await screen.findByText("Your account is deleted")).toBeTruthy();
});

test("offers the export and a fresh start first", async () => {
  await show();
  await press(`delete-account-export-${PLAN_ID}`);
  await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
  await press("delete-account-fresh-start");
  expect(router.calls).toEqual([["push", "/plan-settings"]]);
});

test("a subscription that renews is cancelled in its store, before or after", async () => {
  hub.soldBy(ada.id, "play_store");
  await show();
  await press("delete-account-cancel");
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(
    expect.stringContaining("play.google.com/store/account/subscriptions"),
  );
  await enterCode(CHANGE_CODE);
  await screen.findByText("Your account is deleted");
  expect(screen.getByTestId("delete-account-cancel")).toBeTruthy();
});

test.each([
  [
    "play_store",
    "trial",
    /^Or Google Play charges you when the trial ends, on/,
  ],
  ["app_store", "normal", /^Or the App Store charges you again on/],
])("says who charges next, and when: %s, %s", async (store, period, says) => {
  hub.soldBy(ada.id, store, period);
  hub.subscribe(ada.id, 10);
  await show();
  const row = await screen.findByText(says);
  const ends = new Date(Date.now() + 10 * 86_400_000);
  expect(row).toHaveTextContent(
    new RegExp(`${ends.getDate()} .*${ends.getFullYear()}$`),
  );
});

test("someone whose subscription ended can still export and delete", async () => {
  hub.lapse(ada.id);
  useSession.setState({
    accessUntil: Date.now() - 1000,
    ownAccessUntil: Date.now() - 1000,
  });
  await show();
  // Fresh start is behind the paywall.
  expect(screen.queryByTestId("delete-account-fresh-start")).toBeNull();
  expect(screen.queryByTestId("delete-account-cancel")).toBeNull();
  await enterCode(CHANGE_CODE);
  expect(await screen.findByText("Your account is deleted")).toBeTruthy();
});

test("with a shared plan, says it stays with the others", async () => {
  const [plan] = hub.plans.get(ada.id)!;
  hub.plans.set(ada.id, [
    { ...plan!, member_count: 2 },
    { ...plan!, id: "plan-2", name: "Shop" },
  ]);
  await show();
  expect(screen.getByText(/stay with the others in them/)).toBeTruthy();
  // Before going, its owner can choose who has it next.
  await fireEvent.press(
    screen.getByTestId(`delete-account-hand-over-${plan!.id}`),
  );
  expect(router.calls).toEqual([
    ["push", { pathname: "/together", params: { plan: plan!.id } }],
  ]);
  expect(screen.queryByText("Hand over “Shop”")).toBeNull();
  expect(screen.getByText("Export “Shop”")).toBeTruthy();
});
