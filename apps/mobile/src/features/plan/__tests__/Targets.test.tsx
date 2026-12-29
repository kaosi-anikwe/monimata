// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Targets and Spotlight (7i): the Plan's Spotlight with Top Priorities,
 * Needs attention and Everyday Spendings, category detail, and setting a
 * target from detail and from Edit plan.
 */
import type {
  BudgetResponse,
  CategoryTarget,
  CategoryTargetUpsert,
  Nudge,
  TopPriorities,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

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
import { ThemeProvider, radius } from "@/ui";

import { addMonths, currentMonth, monthName, parseMonth } from "../month";
import { CategoryDetailScreen } from "../screens/CategoryDetailScreen";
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
let month: BudgetResponse;
let priorities: string[];
let savedTargets: (CategoryTargetUpsert | "removed")[];
let nudges: Nudge[];
let opened: string[];

const rentTarget: CategoryTarget = {
  id: "t-rent",
  category_id: "rent",
  frequency: "monthly",
  behavior: "set_aside",
  target_amount: 250_000_000,
  day_of_week: null,
  day_of_month: null,
  target_date: null,
  repeats: false,
  reason: "Home sweet home",
  updated_at: `${MONTH}-01T09:00:00Z`,
};

function nudge(id: string, categoryId: string): Nudge {
  return {
    id,
    trigger_type: "nudge",
    title: `Nudge ${id}`,
    message: "Rent is due on Friday",
    plan_id: PLAN_ID,
    category_id: categoryId,
    is_opened: false,
    is_dismissed: false,
    delivered_at: null,
    created_at: new Date().toISOString(),
    kind: "nudge",
    context: { screen: "target" } as Nudge["context"],
  };
}

beforeEach(async () => {
  userStorage(ada.id).clearAll();
  queryClient.clear();
  resetRouter();
  month = budget(MONTH);
  priorities = [];
  savedTargets = [];
  nudges = [];
  opened = [];
  useUndoStack.setState({ done: [], undone: [], notice: null });
  setAmountsHidden(false);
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
    api.get("/nudges", ({ query, response }) => {
      const categoryId = query.get("category_id");
      return response(200).json({
        nudges: nudges.filter(
          (n) => !categoryId || n.category_id === categoryId,
        ),
        next_cursor: null,
      });
    }),
    api.post("/nudges/{nudge_id}/open", ({ params, response }) => {
      opened.push(params.nudge_id);
      return response(200).json(nudges[0]!);
    }),
    api.get("/plans/{plan_id}/budget", ({ response }) =>
      response(200).json(month),
    ),
    api.get("/plans/{plan_id}/income", ({ response }) =>
      response(200).json({ sources: [], total: 0 }),
    ),
    api.get("/plans/{plan_id}/top-priorities", ({ response }) =>
      response(200).json({ category_ids: priorities }),
    ),
    api.put(
      "/plans/{plan_id}/top-priorities",
      async ({ request, response }) => {
        priorities = ((await request.json()) as TopPriorities).category_ids;
        return response(200).json({ category_ids: priorities });
      },
    ),
    api.get(
      "/plans/{plan_id}/categories/{category_id}/target",
      ({ params, response }) =>
        response(200).json(
          params.category_id === "rent" ? rentTarget : (null as never),
        ),
    ),
    api.put(
      "/plans/{plan_id}/categories/{category_id}/target",
      async ({ request, params, response }) => {
        const body = (await request.json()) as CategoryTargetUpsert;
        savedTargets.push(body);
        return response(200).json({
          ...rentTarget,
          ...body,
          category_id: params.category_id,
        } as CategoryTarget);
      },
    ),
    api.delete(
      "/plans/{plan_id}/categories/{category_id}/target",
      ({ response }) => {
        savedTargets.push("removed");
        return response(204).empty();
      },
    ),
  );
});

afterEach(() => settleQueries(queryClient));

async function show(node: ReactNode) {
  await render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>{node}</ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

const sheetIsOpen = () => screen.queryByTestId("target-sheet") !== null;

async function spotlight() {
  await show(<PlanScreen />);
  await screen.findByText("Rent");
  await fireEvent.press(screen.getByRole("tab", { name: "Spotlight" }));
}

describe("Transactions to review", () => {
  beforeEach(() => {
    server.use(
      api.get("/plans/{plan_id}/review/count", ({ response }) =>
        response(200).json({ count: 12 }),
      ),
    );
  });

  test("lead the Plan's banner, with the problems behind them", async () => {
    await show(<PlanScreen />);
    expect(await screen.findByText("12 transactions to review")).toBeTruthy();
    expect(screen.getByText("2 more need attention")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("attention-banner-review"));
    expect(router.calls).toEqual([["push", "/review"]]);
  });

  test("and Spotlight's Needs attention", async () => {
    await spotlight();
    await fireEvent.press(await screen.findByTestId("attention-review"));
    expect(router.calls).toEqual([["push", "/review"]]);
  });
});

describe("Spotlight", () => {
  test("shows what needs attention and where the money's going, and is kept per plan", async () => {
    await spotlight();
    expect(
      await screen.findByText("What matters most this month?"),
    ).toBeTruthy();
    expect(screen.getByText("Eating out is overspent")).toBeTruthy();
    expect(screen.getByText("1 category underfunded")).toBeTruthy();
    expect(screen.getByText("₦6,500.00")).toBeTruthy();
    expect(screen.getByTestId("everyday-eating-out")).toBeTruthy();
    // Filter views are the Categories view's.
    expect(screen.queryByRole("menuitem", { name: "Filter" })).toBeNull();
    expect(userStorage(ada.id).getString(`plan.${PLAN_ID}.mode`)).toBe(
      "spotlight",
    );
  });

  test("picks Top Priorities, shown in the Plan's order", async () => {
    await spotlight();
    await fireEvent.press(await screen.findByTestId("priorities-add"));
    await fireEvent.press(screen.getByTestId("priority-internet"));
    await fireEvent.press(screen.getByTestId("priority-rent"));
    await fireEvent.press(screen.getByTestId("priorities-save"));
    await waitFor(() => expect(priorities).toEqual(["internet", "rent"]));
    expect(await screen.findByText("Top priorities")).toBeTruthy();
    expect(screen.queryByTestId("priorities-empty")).toBeNull();
  });

  test("Needs attention's rows open what fixes them", async () => {
    const rent = month.groups[0]!.categories[0]!;
    rent.snoozed = true;
    await spotlight();
    await fireEvent.press(
      await screen.findByTestId("attention-overspent-eating-out"),
    );
    expect(screen.getByTestId("cover-sheet")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("attention-snoozed"));
    // Back to Categories, showing the snoozed ones.
    expect(await screen.findByTestId("filter-clear")).toBeTruthy();
    expect(screen.getByTestId("category-rent")).toBeTruthy();
    expect(screen.queryByTestId("category-internet")).toBeNull();
  });

  test("lists unread Nudges about the plan's categories", async () => {
    nudges = [nudge("n1", "rent")];
    await spotlight();
    await fireEvent.press(await screen.findByText("Nudge n1"));
    await waitFor(() => expect(opened).toEqual(["n1"]));
    expect(await screen.findByTestId("nudge-sheet")).toBeTruthy();
  });

  test("problems and Nudges are one list, each read as a whole", async () => {
    nudges = [nudge("n1", "rent")];
    await spotlight();
    const problem = await screen.findByTestId("attention-overspent-eating-out");
    expect(problem.props.accessibilityLabel).toMatch(
      /^Eating out is overspent, cover .+ from another category$/,
    );
    expect(problem).toHaveStyle({ borderTopLeftRadius: radius.lg });
    // The last problem's lower corners stay tight: the Nudge comes after it.
    expect(screen.getByTestId("attention-underfunded")).toHaveStyle({
      borderBottomLeftRadius: radius.xs,
    });
    expect(await screen.findByTestId("nudge-n1")).toHaveStyle({
      borderTopLeftRadius: radius.xs,
      borderBottomLeftRadius: radius.lg,
    });
  });

  test("a category row opens its detail", async () => {
    await show(<PlanScreen />);
    await fireEvent.press(await screen.findByTestId("category-rent"));
    expect(router.calls).toContainEqual([
      "push",
      { pathname: "/category/[id]", params: { id: "rent" } },
    ]);
  });
});

describe("Category detail", () => {
  test("shows its month, target, moves and Nudges", async () => {
    router.params = { id: "rent" };
    nudges = [nudge("n1", "rent")];
    await show(<CategoryDetailScreen />);
    expect(await screen.findByText("Fully funded")).toBeTruthy();
    expect(screen.queryByText("Repeats still due")).toBeNull();
    // How Available adds up.
    expect(screen.getByText("Carried over")).toBeTruthy();
    expect(
      screen.getByText(`Assigned in ${monthName(parseMonth(MONTH).index)}`),
    ).toBeTruthy();
    expect(screen.getByText("Activity")).toBeTruthy();
    expect(screen.getByText("Rent target")).toBeTruthy();
    expect(await screen.findByText("Home sweet home")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.getByText("You've assigned everything 🎉")).toBeTruthy();
    expect(await screen.findByText("Nudge n1")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("category-moves"));
    expect(router.calls).toContainEqual([
      "push",
      { pathname: "/moves", params: { category: "rent" } },
    ]);
  });

  test("says what its repeats still have to spend, when they do", async () => {
    router.params = { id: "insurance" };
    const insurance = month.groups[0]!.categories[2]!;
    insurance.repeats_due = 4_500_000;
    insurance.required_this_month = 4_500_000;
    insurance.progress = { ...insurance.progress, needed: 4_500_000 };
    await show(<CategoryDetailScreen />);
    expect(await screen.findByText("Repeats still due")).toBeTruthy();
    expect(screen.getByText("₦4,500.00")).toBeTruthy();
    expect(screen.getByText("Underfunded")).toBeTruthy();
    expect(screen.getByTestId("category-add-target")).toBeTruthy();
  });

  test("a target whose date has passed says so, and asks for nothing", async () => {
    router.params = { id: "insurance" };
    Object.assign(month.groups[0]!.categories[2]!, {
      target_amount: 120_000_000,
      target_frequency: "custom",
      target_behavior: "refill",
      target_date: "2020-03-20",
    });
    await show(<CategoryDetailScreen />);
    expect(await screen.findByText("Ended")).toBeTruthy();
    expect(screen.getByText(/by 20 March 2020/)).toBeTruthy();
    expect(screen.getByText("Edit it to save by a new date")).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.getByTestId("category-edit-target")).toBeTruthy();
    expect(screen.queryByTestId("category-snooze")).toBeNull();
  });

  test("snoozes its target for the month, and ends that", async () => {
    router.params = { id: "rent" };
    const rent = month.groups[0]!.categories[0]!;
    const asked: string[] = [];
    server.use(
      api.put(
        "/plans/{plan_id}/categories/{category_id}/snooze",
        ({ params, query, response }) => {
          asked.push(`snooze ${params.category_id} ${query.get("month")}`);
          rent.snoozed = true;
          return response(204).empty();
        },
      ),
      api.delete(
        "/plans/{plan_id}/categories/{category_id}/snooze",
        ({ params, query, response }) => {
          asked.push(`end ${params.category_id} ${query.get("month")}`);
          rent.snoozed = false;
          return response(204).empty();
        },
      ),
    );
    await show(<CategoryDetailScreen />);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Snooze this month" }),
    );
    const next = monthName(parseMonth(addMonths(MONTH, 1)).index);
    expect(
      await screen.findByText(`It asks for nothing until ${next}`),
    ).toBeTruthy();
    // What it has of its target isn't the point this month.
    expect(screen.queryByText(/%/)).toBeNull();
    await fireEvent.press(
      await screen.findByRole("button", { name: "End snooze" }),
    );
    expect(
      await screen.findByRole("button", { name: "Snooze this month" }),
    ).toBeTruthy();
    expect(asked).toEqual([`snooze rent ${MONTH}`, `end rent ${MONTH}`]);
  });

  test("says so when a snooze doesn't go through", async () => {
    router.params = { id: "rent" };
    server.use(
      http.put("*/categories/rent/snooze", () => HttpResponse.error()),
    );
    await show(<CategoryDetailScreen />);
    await fireEvent.press(await screen.findByTestId("category-snooze"));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Snooze this month")).toBeTruthy();
  });

  test("Assign and Move money open the sheet for this category", async () => {
    router.params = { id: "rent" };
    await show(<CategoryDetailScreen />);
    await fireEvent.press(await screen.findByTestId("category-assign"));
    expect(screen.getByTestId("assign-amount")).toBeTruthy();
  });

  test("adds a target", async () => {
    router.params = { id: "insurance" };
    await show(<CategoryDetailScreen />);
    await fireEvent.press(await screen.findByTestId("category-add-target"));
    await fireEvent.changeText(screen.getByTestId("target-amount"), "18,500");
    await fireEvent.changeText(
      screen.getByTestId("target-reason"),
      "Car insurance",
    );
    await fireEvent.press(screen.getByTestId("target-refill"));
    await fireEvent.press(screen.getByTestId("target-save"));
    await waitFor(() =>
      expect(savedTargets).toEqual([
        {
          frequency: "monthly",
          behavior: "refill",
          target_amount: 18_500_000,
          day_of_month: 0,
          reason: "Car insurance",
        },
      ]),
    );
    await waitFor(() => expect(sheetIsOpen()).toBe(false));
  });

  test("picks a day of the week or of the month", async () => {
    router.params = { id: "insurance" };
    await show(<CategoryDetailScreen />);
    await fireEvent.press(await screen.findByTestId("category-add-target"));
    await fireEvent.changeText(screen.getByTestId("target-amount"), "5,000");
    expect(screen.getByLabelText("Needed by, Last day")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "31st" })).toBeNull();
    await fireEvent.press(screen.getByTestId("target-month-day"));
    expect(screen.getByRole("radio", { name: "Last day" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "31st" }));
    expect(screen.getByLabelText("Needed by, 31st")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "31st" })).toBeNull();
    expect(screen.getByText("In shorter months, the last day")).toBeTruthy();

    await fireEvent.press(screen.getByRole("radio", { name: "Weekly" }));
    expect(screen.getByLabelText("Needed by, Sunday")).toBeTruthy();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Friday" }));
    await fireEvent.press(screen.getByTestId("target-save"));
    await waitFor(() =>
      expect(savedTargets).toEqual([
        expect.objectContaining({ frequency: "weekly", day_of_week: 4 }),
      ]),
    );
  });

  test("a target by a date needs its date before it saves", async () => {
    router.params = { id: "insurance" };
    await show(<CategoryDetailScreen />);
    await fireEvent.press(await screen.findByTestId("category-add-target"));
    await fireEvent.changeText(screen.getByTestId("target-amount"), "100000");
    await fireEvent.press(screen.getByRole("radio", { name: "By date" }));
    expect(screen.getByTestId("target-save")).toBeDisabled();
    expect(screen.queryByTestId("target-refill")).toBeNull();
  });

  test("its amount shows in the field and what repeats it, even while hidden", async () => {
    setAmountsHidden(true);
    router.params = { id: "rent" };
    await show(<CategoryDetailScreen />);
    await screen.findByText("Home sweet home");
    expect(amountsOnScreen()).toEqual([]);
    await fireEvent.press(screen.getByTestId("category-edit-target"));
    expect(screen.getByTestId("target-amount").props.value).toBe("250,000");
    await fireEvent.changeText(screen.getByTestId("target-amount"), "1250000");
    expect(screen.getByTestId("target-amount").props.value).toBe("1,250,000");
    expect(screen.getByText("Refill up to ₦1,250,000.00")).toBeTruthy();
    expect(screen.getByText("Set aside another ₦1,250,000.00")).toBeTruthy();
  });

  test("removes a target", async () => {
    router.params = { id: "rent" };
    await show(<CategoryDetailScreen />);
    await screen.findByText("Home sweet home");
    await fireEvent.press(screen.getByTestId("category-edit-target"));
    expect(screen.getByTestId("target-amount").props.value).toBe("250,000");
    await fireEvent.press(screen.getByTestId("target-remove"));
    await waitFor(() => expect(savedTargets).toEqual(["removed"]));
    await waitFor(() => expect(sheetIsOpen()).toBe(false));
  });
});

describe("Edit plan", () => {
  test("what's typed before the target has loaded stays", async () => {
    let load = () => {};
    const loaded = new Promise<void>((resolve) => (load = resolve));
    server.use(
      api.get(
        "/plans/{plan_id}/categories/{category_id}/target",
        async ({ response }) => {
          await loaded;
          return response(200).json(null as never);
        },
      ),
    );
    await show(<EditPlanScreen />);
    await fireEvent.press(await screen.findByTestId("edit-target-insurance"));
    await fireEvent.changeText(screen.getByTestId("target-amount"), "5,000");
    load();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByTestId("target-amount").props.value).toBe("5,000");
  });

  test("each row adds or edits its target", async () => {
    await show(<EditPlanScreen />);
    expect(await screen.findByTestId("edit-target-rent")).toHaveTextContent(
      "Edit target",
    );
    await fireEvent.press(screen.getByTestId("edit-target-insurance"));
    expect(await screen.findByTestId("target-sheet")).toBeTruthy();
    expect(screen.getByText("Insurance target")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("target-amount"), "5,000");
    await fireEvent.press(screen.getByTestId("target-save"));
    await waitFor(() => expect(sheetIsOpen()).toBe(false));
  });
});
