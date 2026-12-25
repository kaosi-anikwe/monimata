/** Reflect: the month in brief, and Spending with its filter and rows. */
import type {
  Account,
  ReflectOverview,
  SpendingPeriod,
  SpendingReport,
  SpendingRow,
  Transaction,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import {
  addMonths,
  currentMonth,
  longMonthLabel,
  monthName,
  parseMonth,
  shortMonthName,
} from "@/features/plan/month";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { budget } from "@/test/budget";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { ReflectScreen } from "../screens/ReflectScreen";
import { SpendingOnScreen } from "../screens/SpendingOnScreen";
import { SpendingScreen } from "../screens/SpendingScreen";
import { paramsOf } from "../subject";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

const THIS = currentMonth();
const LAST = addMonths(THIS, -1);
const thisMonth = monthName(parseMonth(THIS).index);

const row = (more: Partial<SpendingRow>): SpendingRow => ({
  category_id: null,
  merchant: null,
  name: null,
  emoji: null,
  spent: 0,
  share: 0,
  transactions: 1,
  ...more,
});

const rent = row({
  category_id: "rent",
  name: "Rent",
  emoji: "🏠",
  spent: 60_000_000,
  share: 0.75,
});
const unfiled = row({ spent: 20_000_000, share: 0.25, transactions: 3 });
const shop = row({
  merchant: "corner shop",
  name: "Corner Shop",
  spent: 80_000_000,
  share: 1,
});

function period(month: string | null, rows: SpendingRow[]): SpendingPeriod {
  return {
    month,
    spent: rows.reduce((sum, r) => sum + r.spent, 0),
    rows,
    rest: null,
  };
}

let overview: ReflectOverview;
let asked: URLSearchParams[];
let listed: URLSearchParams[];

beforeEach(async () => {
  resetRouter();
  queryClient.clear();
  asked = [];
  listed = [];
  overview = {
    this_month: {
      until: `${THIS}-20`,
      income: 350_000_000,
      spent: 80_000_000,
      left: 270_000_000,
    },
    last_month: {
      until: `${LAST}-20`,
      income: 350_000_000,
      spent: 92_000_000,
      left: 258_000_000,
    },
    spending: period(THIS, [rent, unfiled]),
    first_month: LAST,
  };
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
  });
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  server.use(
    api.get("/plans/{plan_id}", ({ response }) =>
      response(200).json({
        id: PLAN_ID,
        name: "My plan",
        currency: "NGN",
        role: "owner",
        member_count: 1,
        created_at: "2026-01-01T09:00:00Z",
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/accounts", ({ response }) =>
      response(200).json([
        { id: "gt", name: "Savings" },
        { id: "opay", name: "OPay" },
      ] as Account[]),
    ),
    api.get("/plans/{plan_id}/budget", ({ response }) =>
      response(200).json(budget(THIS)),
    ),
    api.get("/plans/{plan_id}/reports/overview", ({ response }) =>
      response(200).json(overview),
    ),
    api.get("/plans/{plan_id}/reports/spending", ({ request, response }) => {
      const query = new URL(request.url).searchParams;
      asked.push(query);
      const by = query.get("by") === "merchant" ? "merchant" : "category";
      const now = by === "merchant" ? [shop] : [rent, unfiled];
      const report: SpendingReport = {
        by,
        months: [
          ...[-5, -4, -3, -2].map((n) => period(addMonths(THIS, n), [])),
          period(LAST, [{ ...rent, share: 1 }]),
          period(THIS, now),
        ],
        whole: period(null, now),
        first_month: LAST,
        average: 45_000_000,
      };
      return response(200).json(report);
    }),
    api.get(
      "/plans/{plan_id}/reports/spending/transactions",
      ({ request, response }) => {
        listed.push(new URL(request.url).searchParams);
        return response(200).json({
          items: [
            {
              id: "t1",
              account_id: "gt",
              date: new Date().toISOString(),
              amount: -60_000_000,
              narration: "Landlord",
              display_name: "Landlord",
              type: "debit",
              category_id: "rent",
              source: "statement",
              counts: true,
              splits: [],
            } as unknown as Transaction,
          ],
          total: 1,
          page: 1,
          limit: 30,
        });
      },
    ),
  );
});

afterEach(() => settleQueries(queryClient));

async function show(ui: ReactElement) {
  await render(
    <GestureHandlerRootView>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>{ui}</ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>,
  );
}

describe("the tab", () => {
  test("says how the month compares with the last by the same day", async () => {
    await show(<ReflectScreen />);
    expect(await screen.findByText(`${thisMonth} so far`)).toBeTruthy();
    const day = `20 ${shortMonthName(parseMonth(LAST).index)}`;
    expect(screen.getByTestId("this-month-spending")).toHaveTextContent(
      `Spending₦12,000.00 less than by ${day}₦80,000.00`,
    );
    expect(screen.getByTestId("this-month-income")).toHaveTextContent(
      `IncomeThe same as by ${day}₦350,000.00`,
    );
    expect(screen.getByTestId("this-month-left")).toHaveTextContent(
      "Left over₦270,000.00",
    );
  });

  test("leaves the comparison out when last month isn't known", async () => {
    overview = { ...overview, last_month: null };
    await show(<ReflectScreen />);
    expect(await screen.findByTestId("this-month-spending")).toHaveTextContent(
      "Spending₦80,000.00",
    );
  });

  test("its card opens Spending", async () => {
    await show(<ReflectScreen />);
    await fireEvent.press(
      await screen.findByRole("button", {
        name: "Spending. Rent, 75%; No category, 25%",
      }),
    );
    expect(router.calls).toEqual([["push", "/spending"]]);
  });

  test("says so before there are any transactions", async () => {
    overview = { ...overview, first_month: null };
    await show(<ReflectScreen />);
    expect(await screen.findByText("Nothing here yet")).toBeTruthy();
    expect(screen.queryByTestId("spending-card")).toBeNull();
  });
});

describe("Spending", () => {
  test("opens on this month, and a tap on a bar changes the figures", async () => {
    await show(<SpendingScreen />);
    expect(await screen.findByTestId("report-period")).toHaveTextContent(
      `${thisMonth} so far`,
    );
    expect(screen.getByTestId("report-figure")).toHaveTextContent("₦80,000.00");
    expect(screen.getByTestId("report-average")).toHaveTextContent(
      "Monthly average₦45,000.00",
    );
    expect(screen.getByTestId("spending-none")).toHaveTextContent(
      "No category25% · 3 transactions₦20,000.00",
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: `${longMonthLabel(LAST)}, 60,000 Nigerian Naira`,
      }),
    );
    expect(screen.getByTestId("report-period")).toHaveTextContent(
      longMonthLabel(LAST),
    );
    expect(screen.queryByTestId("spending-none")).toBeNull();

    // Again: every month together.
    await fireEvent.press(screen.getByTestId(`spending-chart-${LAST}`));
    expect(screen.getByTestId("report-period")).toHaveTextContent(/ to /);
  });

  test("goes further back, and by merchant", async () => {
    await show(<SpendingScreen />);
    await screen.findByTestId("spending-rent");
    expect(asked.at(-1)?.get("months")).toBe("6");
    await fireEvent.press(screen.getByRole("tab", { name: "All" }));
    await fireEvent.press(screen.getByTestId("by-merchant"));
    await fireEvent.press(await screen.findByTestId("spending-corner shop"));
    expect(asked.at(-1)?.has("months")).toBe(false);
    expect(router.calls).toEqual([
      [
        "push",
        {
          pathname: "/spending/on",
          params: expect.objectContaining({
            name: "Corner Shop",
            merchant: "corner shop",
            range: "all",
            month: THIS,
          }),
        },
      ],
    ]);
  });

  test("a filter narrows it, and is easy to clear", async () => {
    await show(<SpendingScreen />);
    await screen.findByTestId("spending-rent");
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    await fireEvent.press(screen.getByTestId("filter-rent"));
    await fireEvent.press(screen.getByTestId("filter-gt"));
    await fireEvent.press(screen.getByTestId("filter-none"));
    await fireEvent.press(screen.getByTestId("filter-apply"));
    expect(screen.getByTestId("spending-scope")).toHaveTextContent(
      "2 categories · Savings",
    );
    await settleQueries(queryClient);
    const query = asked.at(-1);
    expect(query?.getAll("category_id")).toEqual(["rent"]);
    expect(query?.getAll("account_id")).toEqual(["gt"]);
    expect(query?.get("uncategorised")).toBe("true");
    expect(screen.getByRole("button", { name: "Filter, on" })).toBeTruthy();

    await fireEvent.press(screen.getByTestId("spending-clear"));
    expect(screen.queryByTestId("spending-scope")).toBeNull();
  });

  test("a category's row keeps the accounts, not the other categories", async () => {
    await show(<SpendingScreen />);
    await screen.findByTestId("spending-rent");
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    await fireEvent.press(screen.getByTestId("filter-gt"));
    await fireEvent.press(screen.getByTestId("filter-apply"));
    await settleQueries(queryClient);
    await fireEvent.press(screen.getByTestId("spending-none"));
    expect(router.calls.at(-1)?.[1]).toMatchObject({
      params: { accounts: "gt", categories: undefined, uncategorised: "1" },
    });
  });
});

test("one category's months and the transactions behind them", async () => {
  router.params = paramsOf({
    name: "Rent",
    range: "6",
    month: THIS,
    scope: { accountIds: [], categoryIds: ["rent"], uncategorised: false },
  }) as Record<string, string>;
  await show(<SpendingOnScreen />);
  expect(await screen.findByText("Landlord")).toBeTruthy();
  expect(listed.at(-1)?.get("first")).toBe(THIS);
  expect(listed.at(-1)?.get("category_id")).toBe("rent");

  await fireEvent.press(screen.getByTestId(`spending-chart-${THIS}`));
  await settleQueries(queryClient);
  // From the first month with anything in it.
  expect(listed.at(-1)?.get("first")).toBe(LAST);
  expect(listed.at(-1)?.get("last")).toBe(THIS);
});
