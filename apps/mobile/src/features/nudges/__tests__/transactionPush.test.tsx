// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A transaction's push: its buttons, what tapping it and pressing each one
 * does, and Confirm on Android with the app closed.
 */
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { AppState, Platform } from "react-native";

import { useTransactionNotice } from "@/features/transactions/notice";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { apiUrl } from "@/lib/config";
import {
  onPushInBackground,
  setUpNotifications,
} from "@/lib/notifications/push";
import { queryClient } from "@/lib/query/queryClient";
import { deviceStorage } from "@/lib/storage/storage";
import { ada, fakeJwt } from "@/test/authHub";
import {
  arriveInBackground,
  notifications,
  press,
  pressInBackground,
  resetNotifications,
  tap,
} from "@/test/notifications";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";

import { useNudgeNotifications } from "../hooks/useNudgeNotifications";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("@/lib/auth/session", () => ({
  ...jest.requireActual<typeof import("@/lib/auth/session")>(
    "@/lib/auth/session",
  ),
  // The session is set below, as if already restored.
  restoreSession: async () => {},
}));

const mockRefreshWidgets = jest.fn(async () => {});
jest.mock("@/features/widgets/update", () => ({
  refreshWidgets: () => mockRefreshWidgets(),
}));

startMswServer();
afterEach(() => settleQueries(queryClient));

let filed: { transaction_ids?: string[]; category_id?: string | null }[];
let answer: "files" | "nothing changed" | "fails";
// Each test's transaction has a push of its own.
let push: Record<string, string>;
let count = 0;

function onPlatform(os: "ios" | "android") {
  jest.replaceProperty(Platform, "OS", os);
}
function onScreen(shown: boolean) {
  // The fake's is a function, which can't be replaced.
  Object.assign(AppState, { currentState: shown ? "active" : "background" });
}

beforeEach(async () => {
  queryClient.clear();
  mockRefreshWidgets.mockClear();
  resetRouter();
  resetNotifications();
  deviceStorage().clearAll();
  onlineManager.setOnline(true);
  useTransactionNotice.setState({ notice: null });
  filed = [];
  answer = "files";
  count += 1;
  notifications.pushId = `push-${count}`;
  push = {
    kind: "transaction",
    user_id: ada.id,
    plan_id: PLAN_ID,
    screen: "transaction",
    transaction_id: "tx-1",
    account_id: "acc-1",
    category_id: "groceries",
  };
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
  onScreen(true);
  server.use(
    api.post(
      "/plans/{plan_id}/review/categorise",
      async ({ request, response }) => {
        filed.push((await request.json()) as never);
        if (answer === "fails") {
          return response.untyped(new Response("{}", { status: 503 }));
        }
        const changed = answer === "files" ? 1 : 0;
        return response(200).json({
          changed,
          undo_id: changed ? "undo-1" : null,
          category: { id: "groceries", name: "Groceries" },
        } as never);
      },
    ),
  );
});
afterEach(() => jest.restoreAllMocks());

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
const openApp = () => renderHook(() => useNudgeNotifications(), { wrapper });
const said = () => useTransactionNotice.getState().notice?.message;

/** The app as Android starts it for a button: its code, and no screen. */
function startInBackground() {
  onScreen(false);
  // Its code runs once; the task it sets up stays.
  jest.requireActual("../background");
}

const CONFIRMED = [{ transaction_ids: ["tx-1"], category_id: "groceries" }];

test("only Confirm works without opening the app", async () => {
  setUpNotifications();
  // Every set is there, though the phone takes in one at a time.
  await act(async () => {});
  expect(Object.keys(notifications.buttons).sort()).toEqual([
    "tx_assign",
    "tx_change",
    "tx_choose",
    "tx_confirm",
  ]);
  // Where an iPhone sends it.
  expect(notifications.confirmAt).toBe(`${apiUrl}/pushes/confirm`);
  const opens = (set: string) =>
    notifications.buttons[set]!.map((b) => [
      b.buttonTitle,
      b.options?.opensAppToForeground,
    ]);
  expect(opens("tx_confirm")).toEqual([
    ["Confirm", false],
    ["Change", true],
  ]);
  expect(opens("tx_choose")).toEqual([["Choose category", true]]);
  expect(opens("tx_change")).toEqual([["Change", true]]);
  expect(opens("tx_assign")).toEqual([["Assign", true]]);
});

test("tapping one opens the transaction", async () => {
  await openApp();
  await act(async () => tap(push));
  expect(router.calls).toEqual([
    ["navigate", { pathname: "/transaction/[id]", params: { id: "tx-1" } }],
  ]);
  expect(filed).toEqual([]);
});

test("tapping one with a question opens Review on its card", async () => {
  await openApp();
  await act(async () => tap({ ...push, screen: "review" }));
  expect(router.calls).toEqual([
    ["navigate", { pathname: "/review", params: { first: "tx-1" } }],
  ]);
});

test("tapping the morning's opens Review, or Transactions", async () => {
  await openApp();
  const { transaction_id, account_id, category_id, ...summary } = push;
  await act(async () => tap({ ...summary, screen: "review" }));
  await act(async () => tap({ ...summary, screen: "transactions" }));
  expect(router.calls).toEqual([
    ["navigate", "/review"],
    [
      "navigate",
      { pathname: "/transactions", params: { at: expect.any(String) } },
    ],
  ]);
});

test("Change opens the transaction on its categories", async () => {
  await openApp();
  await act(async () => press("change", push));
  expect(router.calls).toEqual([
    [
      "navigate",
      {
        pathname: "/transaction/[id]",
        params: { id: "tx-1", choose: expect.any(String) },
      },
    ],
  ]);
  expect(notifications.dismissed).toEqual([notifications.pushId]);
});

test("Assign opens the Plan on assigning", async () => {
  await openApp();
  await act(async () => press("assign", push));
  expect(router.calls).toEqual([
    ["navigate", { pathname: "/", params: { assign: expect.any(String) } }],
  ]);
});

test("one from another plan opens that plan first", async () => {
  await openApp();
  await act(async () => tap({ ...push, plan_id: "plan-2" }));
  expect(useSession.getState().planId).toBe("plan-2");
  expect(router.calls).toEqual([
    ["dismissTo", "/"],
    ["navigate", { pathname: "/transaction/[id]", params: { id: "tx-1" } }],
  ]);
});

test("so does its button", async () => {
  await openApp();
  await act(async () => press("assign", { ...push, plan_id: "plan-2" }));
  expect(useSession.getState().planId).toBe("plan-2");
  expect(router.calls).toEqual([
    ["dismissTo", "/"],
    ["navigate", { pathname: "/", params: { assign: expect.any(String) } }],
  ]);
});

test("an iPhone has sent its Confirm, so the app doesn't", async () => {
  await openApp();
  await act(async () => press("confirm", push));
  await act(async () => {});
  expect(filed).toEqual([]);
  expect(router.calls).toEqual([]);
});

test("a button on a push for an earlier user of the phone does nothing", async () => {
  await openApp();
  await act(async () => press("confirm", { ...push, user_id: "someone-else" }));
  await act(async () => {});
  expect(filed).toEqual([]);
  expect(router.calls).toEqual([]);
});

describe("on Android", () => {
  beforeEach(() => onPlatform("android"));

  test("Confirm with the app open leaves the user where they are", async () => {
    await openApp();
    await act(async () => press("confirm", push));
    await waitFor(() => expect(said()).toBe("Filed under Groceries"));
    expect(useTransactionNotice.getState().notice?.action?.label).toBe("Undo");
    expect(router.calls).toEqual([]);
    await waitFor(() =>
      expect(notifications.dismissed).toEqual([notifications.pushId]),
    );
  });

  test("Confirm with the app closed files it and takes the push away", async () => {
    startInBackground();
    await pressInBackground("confirm", push);
    expect(filed).toEqual(CONFIRMED);
    expect(notifications.dismissed).toEqual([notifications.pushId]);
    expect(notifications.shown).toEqual([]);
    expect(said()).toBeUndefined();
    // There's one fewer to review.
    expect(mockRefreshWidgets).toHaveBeenCalledTimes(1);
  });

  test("a push that arrives with the app closed updates the widgets", async () => {
    startInBackground();
    await arriveInBackground(push);
    expect(mockRefreshWidgets).toHaveBeenCalledTimes(1);
    expect(filed).toEqual([]);
  });

  test("on an iPhone too, which hears when that's done", async () => {
    onPlatform("ios");
    const onArrived = jest.fn(async () => {});
    onPushInBackground({ onArrived, onAnswered: async () => {} });
    notifications.arrive?.();
    expect(notifications.arrivalsDone).toBe(0);
    await waitFor(() => expect(notifications.arrivalsDone).toBe(1));
    expect(onArrived).toHaveBeenCalledTimes(1);
  });

  test("it tries even when the phone says a closed app is offline", async () => {
    startInBackground();
    onlineManager.setOnline(false);
    await pressInBackground("confirm", push);
    expect(filed).toEqual(CONFIRMED);
  });

  test("one that fails comes back saying so, and can be confirmed again", async () => {
    answer = "fails";
    startInBackground();
    await pressInBackground("confirm", push);
    expect(notifications.dismissed).toEqual([]);
    expect(notifications.shown).toHaveLength(1);
    const [again] = notifications.shown;
    expect(again).toMatchObject({
      identifier: notifications.pushId,
      content: {
        title: "₦5,000.00 at Shoprite",
        body: expect.stringMatching(/^Not confirmed\. /),
        data: push,
        categoryIdentifier: "tx_confirm",
      },
    });

    answer = "files";
    await pressInBackground("confirm", push);
    expect(filed).toHaveLength(2);
    expect(notifications.dismissed).toEqual([notifications.pushId]);
  });

  test("for someone who signed out since, the push only goes away", async () => {
    startInBackground();
    await pressInBackground("confirm", { ...push, user_id: "someone-else" });
    expect(filed).toEqual([]);
    expect(notifications.dismissed).toEqual([notifications.pushId]);
  });

  test("a press reported to the app and in the background counts once", async () => {
    startInBackground();
    const { confirmFromPush } =
      jest.requireActual<typeof import("../buttons")>("../buttons");
    const pressed = {
      id: notifications.pushId,
      title: null,
      data: push,
      button: "confirm" as const,
    };
    await Promise.all([confirmFromPush(pressed), confirmFromPush(pressed)]);
    expect(filed).toEqual(CONFIRMED);
  });
});
