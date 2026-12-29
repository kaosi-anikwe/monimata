// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Moving money on the Plan (7g): assigning and moving from the Assign
 * sheet, covering overspending, and undoing and redoing from the snackbar
 * and the ⋯ menu.
 */
import type {
  AutoAssignOption,
  BudgetChange,
  BudgetChangePayload,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { http, HttpResponse } from "msw";

import { meQuery } from "@/lib/auth/gateway";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { setAmountsHidden } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import { amountsOnScreen } from "@/test/amounts";
import { ada, fakeJwt } from "@/test/authHub";
import { budget } from "@/test/budget";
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

import { currentMonth } from "../month";
import { PlanScreen } from "../screens/PlanScreen";
import { usePlanView } from "../store";
import { useUndoStack } from "../undo";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

const MONTH = currentMonth();
let sent: BudgetChangePayload[] = [];
let steps: string[] = [];

/** The API's answer: the change as saved. */
function saved(body: BudgetChangePayload, undone = false): BudgetChange {
  const names: Record<string, string> = {
    rent: "Rent",
    internet: "Internet & Data",
    insurance: "Insurance",
    "eating-out": "Eating out",
  };
  const ref = (id: string | null | undefined) =>
    id ? { id, name: names[id] ?? id, emoji: "🏠" } : null;
  return {
    id: "change-1",
    kind: body.kind,
    month: body.month,
    created_at: new Date().toISOString(),
    undone,
    moves: body.moves.map((m, i) => ({
      id: `move-${i}`,
      change_id: "change-1",
      kind: body.kind,
      month: body.month,
      from_category: ref(m.from_category_id),
      to_category: ref(m.to_category_id),
      amount: m.amount,
      created_at: new Date().toISOString(),
    })),
  };
}

beforeEach(async () => {
  resetRouter();
  setAmountsHidden(false);
  userStorage(ada.id).clearAll();
  queryClient.clear();
  sent = [];
  steps = [];
  useUndoStack.setState({ done: [], undone: [], notice: null });
  usePlanView.setState({
    month: MONTH,
    collapsed: {},
    categoryView: {},
    filterView: {},
    mode: {},
  });
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  queryClient.setQueryData(meQuery.queryKey, ada);
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  let last: BudgetChangePayload | null = null;
  server.use(
    http.get(`${AUTH_URL}/auth/me`, () => HttpResponse.json(ada)),
    api.get("/plans/{plan_id}", ({ response }) =>
      response(200).json({
        id: PLAN_ID,
        name: "My plan",
        currency: "NGN",
        role: "owner",
        member_count: 1,
        owner_name: "Ada Obi",
        is_locked: false,
        has_transactions: true,
        created_at: `${MONTH}-01T09:00:00Z`,
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/review/count", ({ response }) =>
      response(200).json({ count: 0 }),
    ),
    api.get("/nudges/unread", ({ response }) =>
      response(200).json({ nudges: 0, updates: 0 }),
    ),
    api.get("/plans/{plan_id}/budget", ({ response }) =>
      response(200).json(budget(MONTH)),
    ),
    api.post(
      "/plans/{plan_id}/budget/changes",
      async ({ request, response }) => {
        last = (await request.json()) as BudgetChangePayload;
        sent.push(last);
        return response(201).json(saved(last));
      },
    ),
    api.post(
      "/plans/{plan_id}/budget/changes/{change_id}/undo",
      ({ params, response }) => {
        steps.push(`undo ${params.change_id}`);
        return response(200).json(saved(last!, true));
      },
    ),
    api.post(
      "/plans/{plan_id}/budget/changes/{change_id}/redo",
      ({ params, response }) => {
        steps.push(`redo ${params.change_id}`);
        return response(200).json(saved(last!));
      },
    ),
  );
});

afterEach(() => settleQueries(queryClient));

/** Shows the Plan, once Ready to Assign shows `ready`. */
async function show(ready = "₦12,000") {
  await render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>
          <PlanScreen />
        </ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("ready-to-assign")).toHaveTextContent(ready),
  );
}

test("+ Assign gives a category what it needs, and the snackbar undoes it", async () => {
  await show();
  await fireEvent.press(screen.getByTestId("plan-assign"));
  // Categories that still need money come first.
  await fireEvent.press(await screen.findByTestId("assign-to-internet"));
  await fireEvent.press(screen.getByText("Needed ₦6,500.00"));
  await fireEvent.press(screen.getByTestId("assign-save"));

  await waitFor(() =>
    expect(sent).toEqual([
      {
        kind: "assign",
        month: MONTH,
        moves: [
          {
            from_category_id: null,
            to_category_id: "internet",
            amount: 6_500_000,
          },
        ],
      },
    ]),
  );
  expect(
    await screen.findByText("Assigned ₦6,500.00 to Internet & Data"),
  ).toBeTruthy();

  await fireEvent.press(screen.getByTestId("plan-snackbar-action"));
  await waitFor(() => expect(steps).toEqual(["undo change-1"]));
  expect(
    await screen.findByText("Undone: Assigned ₦6,500.00 to Internet & Data"),
  ).toBeTruthy();

  await fireEvent.press(screen.getByRole("menuitem", { name: "Redo" }));
  await waitFor(() =>
    expect(steps).toEqual(["undo change-1", "redo change-1"]),
  );
});

test("a push's Assign button opens the Plan on assigning", async () => {
  router.params = { assign: "1" };
  await show();
  expect(await screen.findByTestId("assign-to-internet")).toBeTruthy();
  // Opening another plan starts the screen afresh, with that press done.
  await screen.unmount();
  await show();
  await screen.findByTestId("plan-assign");
  expect(screen.queryByTestId("assign-to-internet")).toBeNull();
});

test("taking from a category makes it a move, up to its Available", async () => {
  await show();
  await fireEvent.press(screen.getByTestId("plan-assign"));
  await fireEvent.press(await screen.findByTestId("assign-to-insurance"));
  await fireEvent.press(
    screen.getByRole("menuitem", { name: "Internet & Data · ₦12,000.00" }),
  );
  expect(screen.getByText("Move money")).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId("assign-amount"), "13000");
  expect(screen.getByTestId("assign-amount")).toHaveProp("value", "13,000");
  expect(screen.getByText("Internet & Data has ₦12,000.00")).toBeTruthy();
  expect(screen.getByTestId("assign-save")).toBeDisabled();

  await fireEvent.changeText(screen.getByTestId("assign-amount"), "2,000");
  await fireEvent.press(screen.getByTestId("assign-save"));
  await waitFor(() =>
    expect(sent[0]).toEqual({
      kind: "move",
      month: MONTH,
      moves: [
        {
          from_category_id: "internet",
          to_category_id: "insurance",
          amount: 2_000_000,
        },
      ],
    }),
  );
  expect(
    await screen.findByText(
      "Moved ₦2,000.00 from Internet & Data to Insurance",
    ),
  ).toBeTruthy();
});

test("the overspent banner covers from Ready to Assign in one tap", async () => {
  await show();
  await fireEvent.press(screen.getByText("Cover 1 overspent category"));
  await fireEvent.press(
    await screen.findByTestId("cover-from-ready-to-assign"),
  );
  await fireEvent.press(screen.getByText("Cover ₦4,000.00"));
  await waitFor(() =>
    expect(sent[0]).toEqual({
      kind: "cover",
      month: MONTH,
      moves: [
        {
          from_category_id: null,
          to_category_id: "eating-out",
          amount: 4_000_000,
        },
      ],
    }),
  );
});

test("a source that isn't enough leaves room to select another", async () => {
  server.use(
    api.get("/plans/{plan_id}/budget", ({ response }) =>
      response(200).json(budget(MONTH, 1_000_000)),
    ),
  );
  await render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>
          <PlanScreen />
        </ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
  await fireEvent.press(await screen.findByText("Cover 1 overspent category"));
  await fireEvent.press(
    await screen.findByTestId("cover-from-ready-to-assign"),
  );
  await fireEvent.press(screen.getByText("Cover ₦1,000.00"));

  expect(await screen.findByText("of ₦4,000.00")).toBeTruthy();
  expect(sent).toEqual([]);
  await fireEvent.press(screen.getByTestId("cover-another"));
  await fireEvent.press(screen.getByTestId("cover-from-internet"));
  await fireEvent.press(screen.getByText("Cover ₦3,000.00"));

  await waitFor(() =>
    expect(sent[0]?.moves).toEqual([
      {
        from_category_id: null,
        to_category_id: "eating-out",
        amount: 1_000_000,
      },
      {
        from_category_id: "internet",
        to_category_id: "eating-out",
        amount: 3_000_000,
      },
    ]),
  );
});

describe("Auto-assign", () => {
  const option = (
    strategy: AutoAssignOption["strategy"],
    total: number,
    count: number,
    ready: number,
  ): AutoAssignOption => ({
    strategy,
    total_assigned: total,
    assignments_made: count,
    ready_to_assign: ready,
  });
  const OPTIONS = [
    option("underfunded", 10_500_000, 2, 0),
    option("assigned_last_month", 90_000_000, 3, -5_000_000),
    option("spent_last_month", 0, 0, 10_500_000),
    option("avg_assigned", 1_000_000, 1, 9_500_000),
    option("avg_spent", 2_000_000, 1, 8_500_000),
    option("reduce_overfunding", -6_000_000, 2, 16_500_000),
  ];

  /** Opens the options, and keeps which ways were asked for. */
  async function open(options = OPTIONS) {
    const asked: (string | undefined)[] = [];
    server.use(
      api.get("/plans/{plan_id}/budget/auto-assign", ({ response }) =>
        response(200).json(options),
      ),
      api.post("/plans/{plan_id}/budget/auto-assign", ({ query, response }) => {
        const strategy = query.get("strategy") ?? undefined;
        asked.push(strategy);
        const chosen = OPTIONS.find((o) => o.strategy === strategy)!;
        return response(200).json({
          month: MONTH,
          change_id: "auto",
          strategy: chosen.strategy,
          assignments_made: chosen.assignments_made,
          total_assigned: chosen.total_assigned,
          still_underfunded: [],
        });
      }),
    );
    await fireEvent.press(screen.getByTestId("plan-assign"));
    await fireEvent.press(await screen.findByTestId("assign-auto"));
    await screen.findByText("Underfunded");
    return asked;
  }

  test("shows what each way would do, and does the one tapped", async () => {
    await show();
    const asked = await open();
    expect(screen.getByText("₦10,500.00")).toBeTruthy();
    expect(screen.getAllByText(/^Takes Ready to Assign/)).toHaveLength(1);
    expect(screen.getByText(/^Takes Ready to Assign to .*₦5,000/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("auto-assign-underfunded"));
    expect(
      await screen.findByText("Assigned ₦10,500.00 to 2 categories"),
    ).toBeTruthy();
    expect(asked).toEqual(["underfunded"]);
  });

  test("a way with nothing to do can't be tapped", async () => {
    await show();
    const asked = await open();
    expect(screen.getByText("Nothing to do")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("auto-assign-spent_last_month"));
    expect(asked).toEqual([]);
  });

  test("Underfunded says when there's no money left for what's needed", async () => {
    await show();
    await open([option("underfunded", 0, 0, 0)]);
    expect(screen.getByText("No money left")).toBeTruthy();
    expect(screen.queryByText("Nothing to do")).toBeNull();
  });

  test("Reduce overfunding says the money went back", async () => {
    await show();
    await open();
    await fireEvent.press(screen.getByTestId("auto-assign-reduce_overfunding"));
    expect(
      await screen.findByText(
        "Moved ₦6,000.00 from 2 categories to Ready to Assign",
      ),
    ).toBeTruthy();
  });

  test("the arrow goes back to the categories", async () => {
    await show();
    await open();
    await fireEvent.press(screen.getByTestId("auto-assign-back"));
    expect(screen.getByTestId("assign-to-internet")).toBeTruthy();
  });

  test("when it fails, it says so and stays open", async () => {
    await show();
    await open();
    server.use(
      http.post("*/budget/auto-assign", () =>
        HttpResponse.json({ detail: "Something broke" }, { status: 500 }),
      ),
    );
    await fireEvent.press(screen.getByTestId("auto-assign-underfunded"));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByTestId("auto-assign-underfunded")).toBeTruthy();
  });

  test("shows no amounts while they're hidden", async () => {
    setAmountsHidden(true);
    await show("₦••••••");
    await open();
    expect(screen.getByText("Takes Ready to Assign below zero")).toBeTruthy();
    expect(amountsOnScreen()).toEqual([]);
    await fireEvent.press(screen.getByTestId("auto-assign-underfunded"));
    expect(
      await screen.findByText("Assigned money to 2 categories"),
    ).toBeTruthy();
  });
});

describe("while amounts are hidden", () => {
  beforeEach(() => setAmountsHidden(true));

  test("assigning shows only the amount in the field, and on its button", async () => {
    await show("₦••••••");
    await fireEvent.press(screen.getByTestId("plan-assign"));
    expect(await screen.findByText("Ready to Assign: ₦••••••")).toBeTruthy();
    expect(
      screen.getByLabelText("Ready to Assign: amount hidden"),
    ).toBeTruthy();
    expect(screen.getByText("₦•••••• needed")).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Internet & Data, amount hidden needed, Available amount hidden",
      ),
    ).toBeTruthy();
    expect(amountsOnScreen()).toEqual([]);

    await fireEvent.press(screen.getByTestId("assign-to-internet"));
    expect(screen.getByLabelText("Available amount hidden")).toBeTruthy();
    expect(screen.getByText("All")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Rent" })).toBeTruthy();
    expect(amountsOnScreen()).toEqual([]);

    await fireEvent.press(screen.getByText("Needed"));
    expect(screen.getByTestId("assign-amount")).toHaveProp("value", "6,500");
    expect(screen.getByText("Assign ₦6,500.00")).toBeTruthy();
    expect(new Set(amountsOnScreen())).toEqual(new Set(["Assign ₦6,500.00"]));

    await fireEvent.press(screen.getByTestId("assign-save"));
    expect(
      await screen.findByText("Assigned money to Internet & Data"),
    ).toBeTruthy();
  });

  test("more than a category has is refused without saying what it has", async () => {
    await show("₦••••••");
    await fireEvent.press(screen.getByTestId("plan-assign"));
    await fireEvent.press(await screen.findByTestId("assign-to-insurance"));
    await fireEvent.press(
      screen.getByRole("menuitem", { name: "Internet & Data" }),
    );
    await fireEvent.changeText(screen.getByTestId("assign-amount"), "13000");
    expect(
      screen.getByText("That's more than Internet & Data has"),
    ).toBeTruthy();
    expect(new Set(amountsOnScreen())).toEqual(new Set(["Move ₦13,000.00"]));
  });

  test("covering says neither what's overspent nor what a category has", async () => {
    server.use(
      api.get("/plans/{plan_id}/budget", ({ response }) =>
        response(200).json(budget(MONTH, 1_000_000)),
      ),
    );
    await show("₦••••••");
    await fireEvent.press(screen.getByText("Cover 1 overspent category"));
    expect(
      await screen.findByLabelText("Ready to Assign, amount hidden available"),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("cover-from-ready-to-assign"));
    expect(screen.getByTestId("cover-take")).toHaveTextContent("Cover");
    expect(amountsOnScreen()).toEqual([]);

    await fireEvent.press(screen.getByTestId("cover-take"));
    expect(await screen.findByText("of ₦••••••")).toBeTruthy();
    expect(screen.getByLabelText("of amount hidden")).toBeTruthy();
    expect(
      screen.getByLabelText("amount hidden of amount hidden covered"),
    ).toBeTruthy();
    expect(amountsOnScreen()).toEqual([]);

    await fireEvent.press(screen.getByTestId("cover-another"));
    await fireEvent.press(screen.getByTestId("cover-from-internet"));
    await fireEvent.press(screen.getByTestId("cover-take"));
    expect(
      await screen.findByText("Covered Eating out's overspending"),
    ).toBeTruthy();
  });
});

test("a snackbar follows the eye, and so does undoing what came before it", async () => {
  await show();
  await fireEvent.press(screen.getByTestId("plan-assign"));
  await fireEvent.press(await screen.findByTestId("assign-to-internet"));
  await fireEvent.press(screen.getByText("Needed ₦6,500.00"));
  await fireEvent.press(screen.getByTestId("assign-save"));
  await screen.findByText("Assigned ₦6,500.00 to Internet & Data");
  expect(amountsOnScreen()).toContain("Assigned ₦6,500.00 to Internet & Data");

  await act(async () => setAmountsHidden(true));
  expect(screen.getByText("Assigned money to Internet & Data")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("plan-snackbar-action"));
  expect(
    await screen.findByText("Undone: Assigned money to Internet & Data"),
  ).toBeTruthy();
  expect(amountsOnScreen()).toEqual([]);
});

describe("the banner shows the most urgent problem", () => {
  function overAssigned() {
    server.use(
      api.get("/plans/{plan_id}/budget", ({ response }) =>
        response(200).json(budget(MONTH, -30_000_000)),
      ),
    );
  }

  test("assigning more than there is comes first, taken back from categories", async () => {
    overAssigned();
    await show("\u2212₦30,000");
    const banner = screen.getByTestId("attention-banner-overAssigned");
    expect(banner).toHaveTextContent(
      "You assigned ₦30,000.00 more than you have",
    );
    await fireEvent.press(banner);
    expect(screen.getByText("Cover Ready to Assign")).toBeTruthy();
    // Ready to Assign is short, so it isn't a source.
    expect(screen.queryByTestId("cover-from-ready-to-assign")).toBeNull();

    await fireEvent.press(screen.getByTestId("cover-from-internet"));
    await fireEvent.press(screen.getByText("Cover ₦12,000.00"));
    await fireEvent.press(await screen.findByTestId("cover-another"));
    await fireEvent.press(screen.getByTestId("cover-from-rent"));
    await fireEvent.press(screen.getByText("Cover ₦18,000.00"));
    await waitFor(() =>
      expect(sent[0]).toEqual({
        kind: "assign",
        month: MONTH,
        moves: [
          {
            from_category_id: "internet",
            to_category_id: null,
            amount: 12_000_000,
          },
          {
            from_category_id: "rent",
            to_category_id: null,
            amount: 18_000_000,
          },
        ],
      }),
    );
    expect(
      await screen.findByText(
        "Moved ₦30,000.00 from 2 categories to Ready to Assign",
      ),
    ).toBeTruthy();
  });

  test("the others are a row away, in Spotlight", async () => {
    overAssigned();
    await show("\u2212₦30,000");
    // Overspent Eating out and underfunded Internet are behind it.
    await fireEvent.press(await screen.findByText("2 more need attention"));
    expect(await screen.findByTestId("spotlight")).toBeTruthy();
    expect(screen.getByTestId("attention-over-assigned")).toBeTruthy();
    expect(screen.queryByTestId("attention-banner")).toBeNull();
  });

  test("with nothing overspent, categories short of money show", async () => {
    const month = budget(MONTH);
    month.groups[1]!.categories[0]!.available = 0;
    server.use(
      api.get("/plans/{plan_id}/budget", ({ response }) =>
        response(200).json(month),
      ),
    );
    await show();
    const banner = screen.getByTestId("attention-banner-underfunded");
    expect(banner).toHaveTextContent("1 category needs ₦6,500.00 more");
    await fireEvent.press(banner);
    expect(screen.getByTestId("assign-sheet")).toBeTruthy();
    expect(screen.queryByTestId("attention-banner-more")).toBeNull();
  });
});
