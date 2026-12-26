// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The Nudges page: the two tabs and their unread counts, rows under their
 * day, opening a nudge, Mark all as read, swiping one away, and more pages.
 */
import type { Nudge, NudgeKind } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { NudgesScreen } from "../screens/NudgesScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

afterEach(() => settleQueries(queryClient));

const HOUR = 3_600_000;
const now = Date.now();

function nudge(id: string, fields: Partial<Nudge> = {}): Nudge {
  return {
    id,
    trigger_type: "nudge",
    title: `Title ${id}`,
    message: `Message ${id}`,
    plan_id: PLAN_ID,
    category_id: null,
    is_opened: false,
    is_dismissed: false,
    delivered_at: null,
    created_at: new Date(now).toISOString(),
    kind: "nudge",
    context: null,
    ...fields,
  };
}

let rows: Record<NudgeKind, Nudge[]>;
let opened: string[];
let dismissed: string[];
let markedAll: string[];

beforeEach(async () => {
  resetRouter();
  queryClient.clear();
  opened = [];
  dismissed = [];
  markedAll = [];
  rows = {
    nudge: [
      nudge("food", {
        title: "Food don almost finish",
        message: "You don use 90% of Food.",
        context: {
          nudge_type: "budget_warning",
          slug: "s",
          gid: "g",
          evt_type: "e",
          screen: "budget",
          transaction_id: "t",
          amount: 1,
        },
      }),
      nudge("old", {
        title: "Last week's nudge",
        is_opened: true,
        created_at: new Date(now - 30 * 24 * HOUR).toISOString(),
      }),
    ],
    update: [
      nudge("alert", {
        kind: "update",
        trigger_type: "statement_processed",
        title: "Statement don enter",
        message: "42 transactions from GTBank",
        context: { nudge_type: "statement_processed", screen: "transactions" },
      }),
    ],
  };
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: now + 86_400_000,
    ownAccessUntil: now + 86_400_000,
  });
  await saveAccessToken(fakeJwt({ sub: ada.id, exp: now / 1000 + 3600 }));
  const unreadOf = (kind: NudgeKind) =>
    rows[kind].filter((n) => !n.is_opened).length;
  server.use(
    api.get("/nudges", ({ query, response }) => {
      const kind = (query.get("kind") ?? "nudge") as NudgeKind;
      return response(200).json({ nudges: rows[kind], next_cursor: null });
    }),
    api.get("/nudges/unread", ({ response }) =>
      response(200).json({
        nudges: unreadOf("nudge"),
        updates: unreadOf("update"),
      }),
    ),
    api.post("/nudges/{nudge_id}/open", ({ params, response }) => {
      opened.push(params.nudge_id);
      for (const list of Object.values(rows)) {
        for (const n of list) if (n.id === params.nudge_id) n.is_opened = true;
      }
      const found = [...rows.nudge, ...rows.update].find(
        (n) => n.id === params.nudge_id,
      )!;
      return response(200).json(found);
    }),
    api.post("/nudges/{nudge_id}/dismiss", ({ params, response }) => {
      dismissed.push(params.nudge_id);
      const found = [...rows.nudge, ...rows.update].find(
        (n) => n.id === params.nudge_id,
      )!;
      for (const kind of ["nudge", "update"] as const) {
        rows[kind] = rows[kind].filter((n) => n.id !== params.nudge_id);
      }
      return response(200).json({ ...found, is_dismissed: true });
    }),
    api.post("/nudges/mark-all-read", ({ query, response }) => {
      const kind = (query.get("kind") ?? "nudge") as NudgeKind;
      markedAll.push(kind);
      for (const n of rows[kind]) n.is_opened = true;
      return response(204).empty();
    }),
  );
});

function show() {
  return render(
    <GestureHandlerRootView>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <NudgesScreen />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>,
  );
}

test("lists nudges under their day, with the unread counts on the tabs", async () => {
  await show();
  expect(await screen.findByText("Food don almost finish")).toBeTruthy();
  expect(screen.getByText("Today")).toBeTruthy();
  expect(screen.getByText("Last week's nudge")).toBeTruthy();
  expect(await screen.findByText("Nudges (1)")).toBeTruthy();
  expect(screen.getByText("Updates (1)")).toBeTruthy();
  expect(screen.getAllByTestId("unread-dot")).toHaveLength(1);
});

test("Updates is the other tab", async () => {
  await show();
  await screen.findByText("Food don almost finish");
  fireEvent.press(screen.getByText("Updates (1)"));
  expect(await screen.findByText("Statement don enter")).toBeTruthy();
  expect(screen.queryByText("Food don almost finish")).toBeNull();
});

test("a push can open the page on Updates", async () => {
  router.params = { tab: "update" };
  await show();
  expect(await screen.findByText("Statement don enter")).toBeTruthy();
});

test("a nudge opens in its sheet, marked read, with a way to its category", async () => {
  rows.nudge[0] = {
    ...rows.nudge[0]!,
    category_id: "food",
    context: {
      nudge_type: "high_spend_pct_90",
      slug: "high_spend_pct_90",
      gid: "spend_alerts",
      evt_type: "debit_cat",
      screen: "budget",
      transaction_id: "tx-1",
      category_id: "food",
      category_name: "Food",
      amount: -4_500_000,
      currency: "NGN",
      match_count: 0,
      spend_pct: 0.9,
      budget_remaining: 5_000_000,
    },
  };
  await show();
  await fireEvent.press(await screen.findByText("Food don almost finish"));
  expect(await screen.findByText("Why you got this")).toBeTruthy();
  expect(screen.getByText("₦4,500.00")).toBeTruthy();
  expect(screen.getByText("90%")).toBeTruthy();
  expect(screen.getByText(/Slow down on Food/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("nudge-go"));
  expect(router.calls).toEqual([
    ["push", { pathname: "/category/[id]", params: { id: "food" } }],
  ]);
  await waitFor(() => expect(opened).toEqual(["food"]));
  expect(screen.queryAllByTestId("unread-dot")).toHaveLength(0);
});

test("an update opens the transaction it's about, marked read", async () => {
  rows.update[0]!.context = {
    nudge_type: "transaction_received",
    screen: "transaction",
    transaction_id: "tx-1",
  };
  router.params = { tab: "update" };
  await show();
  fireEvent.press(await screen.findByText("Statement don enter"));
  await waitFor(() => expect(opened).toEqual(["alert"]));
  expect(router.calls).toEqual([
    ["push", { pathname: "/transaction/[id]", params: { id: "tx-1" } }],
  ]);
});

describe("with several plans", () => {
  const plan = (id: string, name: string) => ({
    id,
    name,
    currency: "NGN",
    role: "owner" as const,
    member_count: 1,
    owner_name: "Ada Obi",
    is_locked: false,
    created_at: "2026-01-01T09:00:00Z",
  });
  beforeEach(() => {
    server.use(
      api.get("/plans", ({ response }) =>
        response(200).json([plan(PLAN_ID, "Home"), plan("plan-2", "Travel")]),
      ),
    );
  });

  test("each row says which plan it's about", async () => {
    rows.nudge[1]!.plan_id = "plan-2";
    await show();
    expect(await screen.findByText("Home")).toBeTruthy();
    expect(screen.getByText("Travel")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Travel, Last week's nudge/ }),
    ).toBeTruthy();
  });

  test("an update opens its plan before what it's about", async () => {
    Object.assign(rows.update[0]!, {
      plan_id: "plan-2",
      context: {
        nudge_type: "transaction_received",
        screen: "transaction",
        transaction_id: "tx-1",
      },
    });
    router.params = { tab: "update" };
    await show();
    fireEvent.press(await screen.findByText("Statement don enter"));
    await waitFor(() => expect(opened).toEqual(["alert"]));
    expect(useSession.getState().planId).toBe("plan-2");
    expect(router.calls).toEqual([
      ["push", { pathname: "/transaction/[id]", params: { id: "tx-1" } }],
    ]);
  });

  test("a nudge's button opens its plan; reading it doesn't", async () => {
    Object.assign(rows.nudge[0]!, {
      plan_id: "plan-2",
      context: { nudge_type: "review_waiting", screen: "review" },
    });
    await show();
    await fireEvent.press(await screen.findByText("Food don almost finish"));
    await screen.findByTestId("nudge-go");
    expect(useSession.getState().planId).toBe(PLAN_ID);
    await fireEvent.press(screen.getByTestId("nudge-go"));
    expect(useSession.getState().planId).toBe("plan-2");
    expect(router.calls).toEqual([["push", "/review"]]);
  });
});

test("with one plan, rows don't name it", async () => {
  await show();
  await screen.findByText("Food don almost finish");
  expect(screen.queryByText("My plan")).toBeNull();
});

test("the evening's nudge leads to Review", async () => {
  rows.nudge.unshift(
    nudge("evening", {
      title: "3 to review",
      message: "3 transactions are waiting for you.",
      context: { nudge_type: "review_waiting", screen: "review" },
    }),
  );
  await show();
  fireEvent.press(await screen.findByText("3 to review"));
  await fireEvent.press(await screen.findByTestId("nudge-go"));
  expect(router.calls).toEqual([["push", "/review"]]);
});

test("Mark all as read clears the tab's unread", async () => {
  await show();
  await screen.findByText("Nudges (1)");
  fireEvent.press(screen.getByTestId("mark-all-read"));
  await waitFor(() => expect(markedAll).toEqual(["nudge"]));
  expect(await screen.findByText("Nudges")).toBeTruthy();
  expect(screen.queryAllByTestId("unread-dot")).toHaveLength(0);
  expect(screen.queryByTestId("mark-all-read")).toBeNull();
});

test("swiping a nudge away dismisses it", async () => {
  await show();
  // The swipe's screen-reader twin.
  const swipeable = await screen.findByTestId("swipe-food");
  await act(async () => {
    fireEvent(swipeable, "accessibilityAction", {
      nativeEvent: { actionName: "dismiss" },
    });
  });
  await waitFor(() => expect(dismissed).toEqual(["food"]));
  expect(screen.queryByText("Food don almost finish")).toBeNull();
  expect(screen.getByText("Last week's nudge")).toBeTruthy();
});

test("an empty tab says what will show up there", async () => {
  rows.nudge = [];
  await show();
  expect(await screen.findByText("No nudges yet")).toBeTruthy();
});

test("loads the next page at the end of the list", async () => {
  const pages: (string | null)[] = [];
  server.use(
    api.get("/nudges", ({ query, response }) => {
      const cursor = query.get("cursor");
      pages.push(cursor);
      return cursor
        ? response(200).json({ nudges: [nudge("second")], next_cursor: null })
        : response(200).json({ nudges: [nudge("first")], next_cursor: "c1" });
    }),
  );
  await show();
  await screen.findByText("Title first");
  fireEvent(screen.getByTestId("nudges-list"), "onEndReached");
  expect(await screen.findByText("Title second")).toBeTruthy();
  expect(pages).toEqual([null, "c1"]);
});

test("the gear opens Notifications settings", async () => {
  await show();
  fireEvent.press(screen.getByTestId("nudges-settings"));
  expect(router.calls).toEqual([["push", "/notification-settings"]]);
});
