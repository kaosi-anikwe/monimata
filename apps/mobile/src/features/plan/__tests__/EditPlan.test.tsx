// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Categories on the Plan and in Edit plan (7h): filter views and the Hidden
 * group, the summary, new categories, renaming a group, deleting a category
 * by merging it, snoozing a target, and income sources.
 */
import type {
  BudgetResponse,
  CategoryCreatePayload,
  CategoryGroupUpdatePayload,
  IncomePayload,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { meQuery } from "@/lib/auth/gateway";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import { ada, fakeJwt } from "@/test/authHub";
import { budget } from "@/test/budget";
import { router, resetRouter } from "@/test/router";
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
import { EditPlanScreen } from "../screens/EditPlanScreen";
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
let calls: string[] = [];
let created: CategoryCreatePayload[] = [];
let groupEdits: CategoryGroupUpdatePayload[] = [];
let income: IncomePayload | null = null;
let leftOver: number | null = null;

function plan(): BudgetResponse {
  const month = budget(MONTH);
  const internet = month.groups[0]!.categories[1]!;
  Object.assign(internet, {
    target_amount: 18_500_000,
    target_frequency: "monthly",
    cost_per_month: 18_500_000,
  });
  return {
    ...month,
    cost_to_be_me: 505_000_000,
    targets_this_month: 18_500_000,
    income_left_over: leftOver,
  };
}

beforeEach(async () => {
  userStorage(ada.id).clearAll();
  queryClient.clear();
  resetRouter();
  calls = [];
  created = [];
  groupEdits = [];
  income = null;
  leftOver = 95_000_000;
  useUndoStack.setState({ done: [], undone: [], notice: null });
  usePlanView.setState({
    month: MONTH,
    collapsed: {},
    categoryView: {},
    filterView: {},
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
      response(200).json(plan()),
    ),
    api.get("/plans/{plan_id}/income", ({ response }) =>
      response(200).json({
        sources: [{ id: "s1", name: "Salary", amount: 600_000_000 }],
        total: 600_000_000,
      }),
    ),
    api.put("/plans/{plan_id}/income", async ({ request, response }) => {
      income = (await request.json()) as IncomePayload;
      return response(200).json({
        sources: income.sources.map((s, i) => ({ id: `s${i}`, ...s })),
        total: income.sources.reduce((sum, s) => sum + s.amount, 0),
      });
    }),
    api.post("/plans/{plan_id}/categories", async ({ request, response }) => {
      const body = (await request.json()) as CategoryCreatePayload;
      created.push(body);
      return response(201).json({
        id: "new",
        group_id: body.group_id,
        name: body.name,
        emoji: body.emoji ?? null,
        sort_order: 9,
        is_hidden: false,
        created_at: new Date().toISOString(),
      });
    }),
    api.patch(
      "/plans/{plan_id}/category-groups/{group_id}",
      async ({ request, params, response }) => {
        groupEdits.push((await request.json()) as CategoryGroupUpdatePayload);
        return response(200).json({
          id: params.group_id,
          name: "Monthly bills",
          sort_order: 0,
          is_hidden: false,
          created_at: new Date().toISOString(),
        });
      },
    ),
    api.delete(
      "/plans/{plan_id}/categories/{category_id}",
      ({ params, query, response }) => {
        const into = query.get("merge_into");
        calls.push(`delete ${params.category_id} into ${into}`);
        if (!into) {
          return response(409).json({
            detail:
              "Choose a category to take this one's money and transactions",
          });
        }
        return response(204).empty();
      },
    ),
    api.put(
      "/plans/{plan_id}/categories/{category_id}/snooze",
      ({ params, query, response }) => {
        calls.push(`snooze ${params.category_id} ${query.get("month")}`);
        return response(204).empty();
      },
    ),
  );
});

afterEach(() => settleQueries(queryClient));

async function show(screenNode: React.ReactNode) {
  await render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>{screenNode}</ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

describe("the Plan", () => {
  test("a filter view lists only its categories, until Show all", async () => {
    await show(<PlanScreen />);
    await screen.findByText("Rent");
    await fireEvent.press(screen.getByRole("menuitem", { name: "Filter" }));
    expect(screen.getByRole("radio", { name: "Underfunded, 1" })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("filter-underfunded"));
    await fireEvent.press(screen.getByTestId("filter-apply"));

    expect(screen.getByText("Internet & Data")).toBeTruthy();
    expect(screen.queryByText("Rent")).toBeNull();
    expect(screen.queryByText("Everyday")).toBeNull();
    expect(userStorage(ada.id).getString(`plan.${PLAN_ID}.filterView`)).toBe(
      "underfunded",
    );

    await fireEvent.press(screen.getByTestId("filter-clear"));
    expect(screen.getByText("Rent")).toBeTruthy();
  });

  test("hidden categories wait, closed, in a Hidden group at the bottom", async () => {
    await show(<PlanScreen />);
    await screen.findByText("Rent");
    expect(screen.queryByText("Old gym")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Hidden,/ }));
    expect(screen.getByText("Old gym")).toBeTruthy();
  });

  test("Edit plan opens from the menu", async () => {
    await show(<PlanScreen />);
    await screen.findByText("Rent");
    await fireEvent.press(screen.getByRole("menuitem", { name: "Edit plan" }));
    expect(router.calls).toContainEqual(["push", "/edit-plan"]);
  });

  test("Plan settings opens from the menu", async () => {
    await show(<PlanScreen />);
    await screen.findByText("Rent");
    await fireEvent.press(
      screen.getByRole("menuitem", { name: "Plan settings" }),
    );
    expect(router.calls).toContainEqual(["push", "/plan-settings"]);
  });
});

describe("Edit plan", () => {
  test("sums up what the plan costs and brings in", async () => {
    await show(<EditPlanScreen />);
    expect(await screen.findByText("₦505,000.00")).toBeTruthy();
    expect(await screen.findByText("₦600,000.00")).toBeTruthy();
    // Monthly Targets, and Internet's own target.
    expect(screen.getAllByText("₦18,500.00")).toHaveLength(2);
    // Bills: Rent's ₦250,000 and Internet's ₦18,500 a month.
    expect(screen.getByText("₦268,500.00")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("edit-plan-done"));
    expect(router.calls).toContainEqual(["back", undefined]);
  });

  test("says what income leaves over, or how far short it is", async () => {
    await show(<EditPlanScreen />);
    const row = await screen.findByTestId("edit-plan-left-over");
    expect(row).toHaveTextContent(/^Left over.*₦95,000\.00$/);
    expect(row).not.toHaveTextContent(/Short/);
  });

  test("income that doesn't cover the plan is short by the rest", async () => {
    leftOver = -25_000_000;
    await show(<EditPlanScreen />);
    const row = await screen.findByTestId("edit-plan-left-over");
    expect(row).toHaveTextContent(/^Short by.*₦25,000\.00$/);
  });

  test("without any income it asks for it, then compares", async () => {
    leftOver = null;
    server.use(
      api.get("/plans/{plan_id}/income", ({ response }) =>
        response(200).json({ sources: [], total: 0 }),
      ),
    );
    await show(<EditPlanScreen />);
    expect(
      await screen.findByText("Add it to see if it covers your plan"),
    ).toBeTruthy();
    expect(screen.queryByTestId("edit-plan-left-over")).toBeNull();

    leftOver = 10_000_000;
    await fireEvent.press(screen.getByTestId("edit-plan-income"));
    await fireEvent.press(screen.getByTestId("income-add"));
    await fireEvent.changeText(screen.getByTestId("income-name"), "Salary");
    await fireEvent.changeText(screen.getByTestId("income-amount"), "515,000");
    await fireEvent.press(screen.getByTestId("income-save"));
    expect(await screen.findByTestId("edit-plan-left-over")).toBeTruthy();
    expect(
      screen.queryByText("Add it to see if it covers your plan"),
    ).toBeNull();
  });

  test("a new category gets a name, a group and an emoji", async () => {
    await show(<EditPlanScreen />);
    await screen.findByText("Rent");
    await fireEvent.press(
      within(screen.getByTestId("edit-plan-add")).getByRole("menuitem", {
        name: "New category",
      }),
    );
    await fireEvent.changeText(
      screen.getByTestId("new-category-name"),
      " Savings goals ",
    );
    await fireEvent.press(screen.getByTestId("new-category-continue"));
    await fireEvent.press(screen.getByTestId("new-category-group-everyday"));
    await fireEvent.press(screen.getByTestId("emoji-💰"));
    await fireEvent.press(screen.getByTestId("new-category-save"));
    await waitFor(() =>
      expect(created).toEqual([
        { group_id: "everyday", name: "Savings goals", emoji: "💰" },
      ]),
    );
  });

  test("a new category from a group's menu goes in that group", async () => {
    await show(<EditPlanScreen />);
    await screen.findByText("Rent");
    const menu = screen.getByTestId("edit-group-menu-everyday");
    await fireEvent.press(
      within(menu).getByRole("menuitem", { name: "New category" }),
    );
    await fireEvent.changeText(
      screen.getByTestId("new-category-name"),
      "Lunch",
    );
    await fireEvent.press(screen.getByTestId("new-category-continue"));
    expect(screen.getByTestId("new-category-group-everyday")).toBeChecked();
    await fireEvent.press(screen.getByTestId("new-category-save"));
    await waitFor(() =>
      expect(created).toEqual([
        expect.objectContaining({ group_id: "everyday", name: "Lunch" }),
      ]),
    );
    // A hidden group has to be shown before it gets more.
    const hidden = screen.getByTestId("edit-group-menu-archived");
    expect(
      within(hidden).queryByRole("menuitem", { name: "New category" }),
    ).toBeNull();
  });

  test("renames a group from its menu", async () => {
    await show(<EditPlanScreen />);
    await screen.findByText("Rent");
    const bills = screen.getByTestId("edit-group-bills");
    await fireEvent.press(
      within(bills).getByRole("menuitem", { name: "Rename" }),
    );
    await fireEvent.changeText(
      screen.getByTestId("rename-group-name"),
      "Monthly bills",
    );
    await fireEvent.press(screen.getByTestId("rename-group-save"));
    await waitFor(() =>
      expect(groupEdits).toEqual([{ name: "Monthly bills" }]),
    );
  });

  test("a category with money is merged into another as it's deleted", async () => {
    await show(<EditPlanScreen />);
    await fireEvent.press(await screen.findByTestId("edit-category-rent"));
    await fireEvent.press(screen.getByTestId("edit-category-delete"));
    await fireEvent.press(screen.getByTestId("delete-category-confirm"));
    // The API says it has history: pick where it goes.
    await fireEvent.press(await screen.findByTestId("merge-into-insurance"));
    await fireEvent.press(screen.getByTestId("delete-category-confirm"));
    await waitFor(() =>
      expect(calls).toEqual([
        "delete rent into null",
        "delete rent into insurance",
      ]),
    );
  });

  test("snoozes a target for the month shown", async () => {
    await show(<EditPlanScreen />);
    await fireEvent.press(await screen.findByTestId("edit-category-internet"));
    await fireEvent(
      screen.getByTestId("edit-category-snooze"),
      "valueChange",
      true,
    );
    await waitFor(() => expect(calls).toEqual([`snooze internet ${MONTH}`]));
  });

  test("adds an income source", async () => {
    await show(<EditPlanScreen />);
    await screen.findByText("Rent");
    await fireEvent.press(screen.getByTestId("edit-plan-income"));
    await fireEvent.press(screen.getByTestId("income-add"));
    await fireEvent.changeText(screen.getByTestId("income-name"), "Side gig");
    await fireEvent.changeText(screen.getByTestId("income-amount"), "50,000");
    await fireEvent.press(screen.getByTestId("income-save"));
    await waitFor(() =>
      expect(income).toEqual({
        sources: [
          { name: "Salary", amount: 600_000_000 },
          { name: "Side gig", amount: 50_000_000 },
        ],
      }),
    );
  });
});
