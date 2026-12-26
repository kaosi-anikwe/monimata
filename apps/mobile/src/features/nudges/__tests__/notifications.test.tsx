// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Pushes in the signed-in app: the phone registers its token, a push that
 * arrives refreshes the bell, a tapped push opens what it's about (only the
 * signed-in user's), sign-out takes the phone off the API, and the
 * pre-prompt sheet before the phone's own prompt.
 */
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { ReactNode } from "react";

import { signOut, useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { setUpNotifications } from "@/lib/notifications/push";
import { setAmountsHidden } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";
import { deviceStorage } from "@/lib/storage/storage";
import { ada, fakeJwt } from "@/test/authHub";
import {
  deliver,
  notifications,
  resetNotifications,
  response,
  tap,
} from "@/test/notifications";
import { resetRouter, router } from "@/test/router";
import { http, HttpResponse } from "msw";

import {
  api,
  AUTH_URL,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { useUnreadCounts } from "../api/nudges";
import { PROMPTED_KEY, PushPrompt } from "../components/PushPrompt";
import { useNudgeNotifications } from "../hooks/useNudgeNotifications";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

afterEach(() => settleQueries(queryClient));

let registered: {
  token: string;
  platform: string;
  time_zone: string;
  hide_amounts: boolean;
}[];
let removed: string[];
let opened: string[];
let unread: number;

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  resetNotifications();
  setAmountsHidden(false);
  deviceStorage().clearAll();
  notifications.status = "granted";
  onlineManager.setOnline(true);
  registered = [];
  removed = [];
  opened = [];
  unread = 0;
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  server.use(
    api.put("/devices", async ({ request, response }) => {
      registered.push((await request.json()) as never);
      return response(204).empty();
    }),
    api.delete("/devices/{token}", ({ params, response }) => {
      removed.push(params.token);
      return response(204).empty();
    }),
    api.get("/nudges/unread", ({ response }) =>
      response(200).json({ nudges: unread, updates: 0 }),
    ),
    api.post("/nudges/{nudge_id}/open", ({ params, response }) => {
      opened.push(params.nudge_id);
      return response(200).json({} as never);
    }),
    http.post(`${AUTH_URL}/auth/logout`, () =>
      HttpResponse.json({ detail: "ok" }),
    ),
  );
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

test("registers the phone's token, time zone and whether it hides amounts", async () => {
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await waitFor(() => expect(registered).toHaveLength(1));
  expect(registered[0]).toEqual({
    token: notifications.token,
    platform: "ios",
    time_zone: expect.any(String),
    hide_amounts: false,
  });
});

test("hiding amounts tells the API, so pushes hide them too", async () => {
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await waitFor(() => expect(registered).toHaveLength(1));
  await act(async () => setAmountsHidden(true));
  await waitFor(() => expect(registered).toHaveLength(2));
  expect(registered[1]!.hide_amounts).toBe(true);
});

test("hiding amounts offline tells the API once online", async () => {
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await waitFor(() => expect(registered).toHaveLength(1));
  await act(async () => onlineManager.setOnline(false));
  await act(async () => setAmountsHidden(true));
  await act(async () => {});
  expect(registered).toHaveLength(1);
  await act(async () => onlineManager.setOnline(true));
  await waitFor(() => expect(registered).toHaveLength(2));
  expect(registered[1]!.hide_amounts).toBe(true);
});

test("doesn't register while pushes aren't allowed", async () => {
  notifications.status = "denied";
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await act(async () => {});
  expect(registered).toEqual([]);
});

test("a push that arrives refreshes the unread count", async () => {
  // As the bell does: the count is on screen while the push comes in.
  const { result } = await renderHook(
    () => {
      useNudgeNotifications();
      return useUnreadCounts();
    },
    { wrapper },
  );
  await waitFor(() => expect(result.current.data?.nudges).toBe(0));
  unread = 2;
  await act(async () =>
    deliver({ user_id: ada.id, nudge_id: "n1", kind: "nudge" }),
  );
  await waitFor(() => expect(result.current.data?.nudges).toBe(2));
});

test("a tapped budget nudge opens the Plan and is marked read", async () => {
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await act(async () =>
    tap({ user_id: ada.id, nudge_id: "n1", kind: "nudge", screen: "budget" }),
  );
  expect(router.calls).toEqual([["navigate", "/"]]);
  await waitFor(() => expect(opened).toEqual(["n1"]));
});

test("a tapped update with nowhere of its own opens Updates", async () => {
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await act(async () =>
    tap({
      user_id: ada.id,
      nudge_id: "u1",
      kind: "update",
      screen: "settings",
    }),
  );
  expect(router.calls).toEqual([
    ["navigate", { pathname: "/nudges", params: { tab: "update" } }],
  ]);
});

test("the push that started the app is opened once", async () => {
  notifications.lastResponse = response({
    user_id: ada.id,
    nudge_id: "n9",
    screen: "accounts",
  });
  await renderHook(() => useNudgeNotifications(), { wrapper });
  expect(router.calls).toEqual([["navigate", "/accounts"]]);
  expect(notifications.lastResponse).toBeNull();
});

test("a push for someone else who used the phone is ignored", async () => {
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await act(async () =>
    tap({ user_id: "someone-else", nudge_id: "x", screen: "budget" }),
  );
  await act(async () => {});
  expect(router.calls).toEqual([]);
  expect(opened).toEqual([]);
});

test("signing out takes the phone off the API", async () => {
  setUpNotifications();
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await waitFor(() => expect(registered).not.toHaveLength(0));
  await act(() => signOut());
  // Those already on the phone could still be confirmed.
  expect(notifications.dismissed).toContain("all");
  await waitFor(() => expect(removed).toEqual([notifications.token]));
  expect(notifications.reachable).toBe(false);
});

test("an expired sign-in stops pushes too, for good", async () => {
  setUpNotifications();
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await waitFor(() => expect(registered).not.toHaveLength(0));
  expect(notifications.reachable).toBe(true);

  await act(() => signOut("expired"));
  await waitFor(() => expect(notifications.reachable).toBe(false));
  // Or Expo would give the registration a new token at the next start.
  expect(notifications.autoRegister).toBe(false);
  // The API would refuse the expired session.
  expect(removed).toEqual([]);
});

test("a sign-in that turns out expired while the phone registers", async () => {
  // As at app start: the app registers while it finds out.
  let arrive = () => {};
  notifications.tokenWait = new Promise((resolve) => (arrive = resolve));
  setUpNotifications();
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await act(() => signOut("expired"));
  await act(async () => arrive());

  await waitFor(() => expect(deviceStorage().getAllKeys()).toEqual([]));
  expect(notifications.reachable).toBe(false);
  expect(notifications.autoRegister).toBe(false);
  expect(registered).toEqual([]);
});

test("signed out offline, the phone stops pushes at its next start", async () => {
  setUpNotifications();
  await renderHook(() => useNudgeNotifications(), { wrapper });
  await waitFor(() => expect(registered).not.toHaveLength(0));
  notifications.canUnregister = false;
  await act(() => signOut());
  expect(notifications.reachable).toBe(true);

  notifications.canUnregister = true;
  jest.isolateModules(() => {
    jest
      .requireActual<typeof import("@/lib/notifications/push")>(
        "@/lib/notifications/push",
      )
      .setUpNotifications();
  });
  await waitFor(() => expect(notifications.reachable).toBe(false));
});

describe("the pre-prompt", () => {
  beforeEach(() => {
    notifications.status = "undetermined";
  });

  function showPrompt() {
    return render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <PushPrompt delayMs={0} />
        </ThemeProvider>
      </QueryClientProvider>,
    );
  }

  test("comes up while undecided, then asks the phone and registers", async () => {
    await showPrompt();
    expect(
      await screen.findByText("Know when your money needs you"),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId("push-prompt-allow"));
    await waitFor(() => expect(registered).toHaveLength(1));
    expect(notifications.prompts).toBe(1);
    expect(deviceStorage().getBoolean(PROMPTED_KEY)).toBe(true);
    await waitFor(() => expect(screen.queryByTestId("push-prompt")).toBeNull());
  });

  test("Not now closes it without asking the phone, and is remembered", async () => {
    await showPrompt();
    fireEvent.press(await screen.findByTestId("push-prompt-later"));
    await waitFor(() => expect(screen.queryByTestId("push-prompt")).toBeNull());
    expect(notifications.prompts).toBe(0);
    expect(deviceStorage().getBoolean(PROMPTED_KEY)).toBe(true);
  });

  test("doesn't come back on a phone that has seen it", async () => {
    deviceStorage().set(PROMPTED_KEY, true);
    await showPrompt();
    // Long enough for the check that would show it.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByTestId("push-prompt")).toBeNull();
  });

  test("comes up on Android, where undecided reads as denied but askable", async () => {
    notifications.status = "denied";
    notifications.canAskAgain = true;
    await showPrompt();
    expect(await screen.findByTestId("push-prompt")).toBeTruthy();
  });

  test("stays away once only the phone's settings can allow it", async () => {
    notifications.status = "denied";
    notifications.canAskAgain = false;
    await showPrompt();
    // It checked, found nothing to ask, and won't check again.
    await waitFor(() =>
      expect(deviceStorage().getBoolean(PROMPTED_KEY)).toBe(true),
    );
    expect(screen.queryByTestId("push-prompt")).toBeNull();
  });
});
