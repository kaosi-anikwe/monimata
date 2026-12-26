// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The Plan tab: Ready to Assign for the month on show, the categories by
 * group, collapsing a group, rings or bars, the month picker and hiding
 * amounts.
 */
import type { Streak } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { http, HttpResponse } from "msw";

import { keepStreak } from "@/features/streak";
import { meQuery } from "@/lib/auth/gateway";
import { useSession } from "@/lib/auth/session";
import { setAmountsHidden } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import { saveAccessToken } from "@/lib/auth/tokens";
import { ada, fakeJwt } from "@/test/authHub";
import { budget } from "@/test/budget";
import { resetRouter, router } from "@/test/router";
import { api, AUTH_URL, PLAN_ID, server, startMswServer } from "@/test/server";
import { streak } from "@/test/streak";
import { ThemeProvider } from "@/ui";

import {
  addMonths,
  currentMonth,
  longMonthLabel,
  parseMonth,
  shortMonthLabel,
} from "../month";
import { PlanScreen } from "../screens/PlanScreen";
import { usePlanView } from "../store";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

// The test runs on today's date: months are worked out from it.
const TODAY = currentMonth();
const PLAN_START = addMonths(TODAY, -4);

let requestedMonths: string[] = [];

/** `month`'s month of the year, in `year`. */
function toYear(month: string, year: number): string {
  return `${year}-${month.slice(5)}`;
}

beforeEach(async () => {
  resetRouter();
  userStorage(ada.id).clearAll();
  queryClient.clear();
  requestedMonths = [];
  setAmountsHidden(false);
  usePlanView.setState({
    month: currentMonth(),
    collapsed: {},
    categoryView: {},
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
        created_at: `${PLAN_START}-03T09:00:00Z`,
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/review/count", ({ response }) =>
      response(200).json({ count: 0 }),
    ),
    api.get("/nudges/unread", ({ response }) =>
      response(200).json({ nudges: 0, updates: 0 }),
    ),
    api.get("/plans/{plan_id}/budget", ({ query, response }) => {
      const month = query.get("month") ?? "";
      requestedMonths.push(month);
      return response(200).json(budget(month));
    }),
  );
});

function show() {
  return render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>
          <PlanScreen />
        </ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

test("shows Ready to Assign for this month and greets the user", async () => {
  await show();
  expect(await screen.findByText("₦12,000")).toBeTruthy();
  expect(
    screen.getByText(`Ready to Assign · ${shortMonthLabel(TODAY)}`),
  ).toBeTruthy();
  expect(screen.getByText(/^Good (morning|afternoon|evening)$/)).toBeTruthy();
  expect(screen.getByText("Ada")).toBeTruthy();
  expect(requestedMonths).toEqual([TODAY]);
});

test("the avatar and greeting open Profile", async () => {
  await show();
  await fireEvent.press(await screen.findByLabelText("Profile, Ada"));
  expect(router.calls).toContainEqual(["push", "/profile"]);
});

test("the menu leads to the other plans", async () => {
  await show();
  await fireEvent.press(
    await screen.findByRole("menuitem", { name: "Switch plan" }),
  );
  expect(router.calls).toContainEqual(["push", "/plans"]);
});

describe("the Streak on the avatar", () => {
  const says = (answer: Streak) =>
    server.use(
      api.get("/streak", ({ response }) => response(200).json(answer)),
    );

  test("is grey until today counts, and leaves the greeting", async () => {
    says(streak(12, { reviewed_today: false }));
    await show();
    expect(
      await screen.findByLabelText(
        "Profile, Ada, 12-day streak, not reviewed yet today",
      ),
    ).toBeTruthy();
    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId("streak-badge-unlit", hidden)).toHaveTextContent(
      "12",
    );
    expect(screen.getByText(/^Good /)).toBeTruthy();

    // The day's first review lights it.
    await act(() => keepStreak(queryClient, streak(13)));
    expect(
      await screen.findByLabelText(
        "Profile, Ada, 13-day streak, reviewed today",
      ),
    ).toBeTruthy();
    expect(screen.getByTestId("streak-badge-lit", hidden)).toBeTruthy();
  });

  test("isn't lit by what the phone saved yesterday", async () => {
    queryClient.setQueryData(["get", "/streak", {}], streak(12), {
      updatedAt: Date.now() - 86_400_000,
    });
    server.use(api.get("/streak", () => new Promise(() => {})));
    await show();
    expect(
      await screen.findByLabelText(
        "Profile, Ada, 12-day streak, not reviewed yet today",
      ),
    ).toBeTruthy();
  });
});

test("lists the categories by group, leaving hidden ones out", async () => {
  await show();
  expect(
    await screen.findByLabelText(
      "Rent, Funded, Available 250,000 Nigerian Naira",
    ),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      "Internet & Data, 6,500 Nigerian Naira more needed, Available 12,000 Nigerian Naira",
    ),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      "Insurance, Not assigned yet, Available 0 Nigerian Naira",
    ),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      "Eating out, 4,000 Nigerian Naira overspent, Available minus 4,000 Nigerian Naira",
    ),
  ).toBeTruthy();
  expect(screen.queryByText("Old gym")).toBeNull();
  expect(screen.queryByText("Archived")).toBeNull();
});

test("collapses a group, and remembers it for this user and plan", async () => {
  await show();
  const bills = await screen.findByTestId("group-bills");
  expect(bills.props.accessibilityState).toMatchObject({ expanded: true });

  await fireEvent.press(bills);
  expect(screen.queryByText("Rent")).toBeNull();
  expect(
    screen.getByTestId("group-bills").props.accessibilityState,
  ).toMatchObject({ expanded: false });
  expect(screen.getByText("Eating out")).toBeTruthy();
  expect(userStorage(ada.id).getString(`plan.${PLAN_ID}.collapsedGroups`)).toBe(
    '["bills"]',
  );

  await fireEvent.press(screen.getByTestId("group-bills"));
  expect(screen.getByText("Rent")).toBeTruthy();
});

test("opens a collapsed group as it was left", async () => {
  userStorage(ada.id).set(
    `plan.${PLAN_ID}.collapsedGroups`,
    JSON.stringify(["everyday"]),
  );
  await show();
  expect(await screen.findByText("Rent")).toBeTruthy();
  expect(screen.queryByText("Eating out")).toBeNull();
});

test("shows categories as bars, or as rings once picked, and remembers it", async () => {
  await show();
  await screen.findByText("Rent");
  // Internet: 12,000 given and none spent, 6,500 still needed.
  expect(screen.getByTestId("category-bar-internet")).toHaveAccessibilityValue({
    now: 65,
  });
  expect(screen.getByTestId("category-bar-eating-out")).toBeTruthy();

  await fireEvent.press(
    screen.getByRole("menuitem", { name: "Show category progress as rings" }),
  );
  expect(screen.queryByTestId("category-bar-internet")).toBeNull();
  expect(userStorage(ada.id).getString("plan.categoryView")).toBe("rings");

  await fireEvent.press(
    screen.getByRole("menuitem", { name: "Show category progress as bars" }),
  );
  expect(screen.getByTestId("category-bar-internet")).toBeTruthy();
});

test("opens in rings when the user last picked them", async () => {
  userStorage(ada.id).set("plan.categoryView", "rings");
  await show();
  await screen.findByText("Rent");
  expect(screen.queryByTestId("category-bar-rent")).toBeNull();
  expect(
    screen.getByRole("menuitem", { name: "Show category progress as bars" }),
  ).toBeTruthy();
});

test("opens in bars when the user last picked them", async () => {
  userStorage(ada.id).set("plan.categoryView", "bars");
  await show();
  expect(await screen.findByTestId("category-bar-rent")).toBeTruthy();
  expect(
    screen.getByRole("menuitem", { name: "Show category progress as rings" }),
  ).toBeTruthy();
});

test("the month picker opens the plan's months and switches to one", async () => {
  await show();
  await screen.findByText("₦12,000");
  await fireEvent.press(screen.getByTestId("pick-month"));

  const picker = screen.getByTestId("month-picker");
  const before = addMonths(PLAN_START, -1);
  const last = addMonths(TODAY, 12);
  // Before the plan's first month, and past a year ahead, are closed.
  const { year } = parseMonth(TODAY);
  if (parseMonth(before).year === year) {
    expect(within(picker).getByTestId(`month-${before}`)).toBeDisabled();
  }
  if (parseMonth(PLAN_START).year === year) {
    expect(within(picker).getByTestId(`month-${PLAN_START}`)).toBeEnabled();
  }
  expect(
    within(picker).getByLabelText(`${longMonthLabel(TODAY)}, this month`),
  ).toBeTruthy();

  await fireEvent.press(within(picker).getByLabelText(`Show ${year + 1}`));
  expect(within(picker).getByTestId(`month-${last}`)).toBeEnabled();
  if (parseMonth(addMonths(last, 1)).year === year + 1) {
    expect(
      within(picker).getByTestId(`month-${addMonths(last, 1)}`),
    ).toBeDisabled();
  }
  expect(
    within(picker).getByText(
      `Months after ${longMonthLabel(last)} open when you plan ahead.`,
    ),
  ).toBeTruthy();
  expect(within(picker).getByLabelText(`Show ${year + 2}`)).toBeDisabled();

  const next = addMonths(TODAY, 2);
  await fireEvent.press(
    within(picker).getByTestId(`month-${toYear(next, year + 1)}`),
  );
  const picked = toYear(next, year + 1);
  expect(
    await screen.findByText(`Ready to Assign · ${shortMonthLabel(picked)}`),
  ).toBeTruthy();
  await waitFor(() => expect(requestedMonths).toContain(picked));
});

test("the eye hides every amount, and remembers it", async () => {
  await show();
  await screen.findByText("₦12,000");
  await fireEvent.press(screen.getByTestId("hide-amounts"));

  expect(screen.queryByText(/₦\d/)).toBeNull();
  expect(screen.getAllByText("₦••••••").length).toBeGreaterThan(4);
  expect(
    screen.getByLabelText(
      "Internet & Data, amount hidden more needed, Available amount hidden",
    ),
  ).toBeTruthy();

  await act(() => setAmountsHidden(false));
  expect(screen.getByText("₦12,000")).toBeTruthy();
});

test("a negative Ready to Assign shows in the danger colour", async () => {
  server.use(
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budget(query.get("month") ?? "", -2_500_500)),
    ),
  );
  await show();
  expect(await screen.findByText("−₦2,500.50")).toBeTruthy();
});

test("explains a failure and tries again", async () => {
  let fail = true;
  server.use(
    api.get("/plans/{plan_id}/budget", ({ query }) =>
      fail
        ? new HttpResponse(null, { status: 500 })
        : HttpResponse.json(budget(query.get("month") ?? "")),
    ),
  );
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  await show();
  expect(await screen.findByText("Your plan didn't load")).toBeTruthy();

  fail = false;
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Rent")).toBeTruthy();
  queryClient.setDefaultOptions(defaults);
});

test("with no open account, offers to add one on the Accounts tab", async () => {
  server.use(
    api.get("/plans/{plan_id}/accounts", ({ response }) =>
      response(200).json([]),
    ),
  );
  await show();
  await fireEvent.press(await screen.findByText("Add account"));
  expect(router.calls).toContainEqual([
    "push",
    { pathname: "/accounts", params: { add: "1" } },
  ]);
});
