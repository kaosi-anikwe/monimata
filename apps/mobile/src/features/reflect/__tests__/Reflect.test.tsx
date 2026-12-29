// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Reflect: the month in brief, and each report with its filter and rows. */
import type {
  Account,
  FlowPeriod,
  FlowReport,
  NetWorthMonth,
  Nudge,
  ReflectOverview,
  ReportRepeat,
  ReportRow,
  SpendingPeriod,
  SpendingReport,
  Transaction,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { File } from "expo-file-system";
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

import { AgeOfMoneyScreen } from "../screens/AgeOfMoneyScreen";
import { IncomeAndSpendingScreen } from "../screens/IncomeAndSpendingScreen";
import { IncomeFromScreen } from "../screens/IncomeFromScreen";
import { NetWorthScreen } from "../screens/NetWorthScreen";
import { ReflectScreen } from "../screens/ReflectScreen";
import { RepeatsScreen } from "../screens/RepeatsScreen";
import { SpendingOnScreen } from "../screens/SpendingOnScreen";
import { SpendingScreen } from "../screens/SpendingScreen";
import { paramsOf } from "../subject";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

jest.mock("expo-file-system", () => ({
  File: { pickFileAsync: jest.fn() },
  Paths: { cache: "cache" },
}));

startMswServer();

const THIS = currentMonth();
const LAST = addMonths(THIS, -1);
const thisMonth = monthName(parseMonth(THIS).index);

const row = (more: Partial<ReportRow>): ReportRow => ({
  category_id: null,
  merchant: null,
  name: null,
  emoji: null,
  amount: 0,
  share: 0,
  transactions: 1,
  ...more,
});

const rent = row({
  category_id: "rent",
  name: "Rent",
  emoji: "🏠",
  amount: 60_000_000,
  share: 0.75,
});
const unfiled = row({ amount: 20_000_000, share: 0.25, transactions: 3 });
const shop = row({
  merchant: "corner shop",
  name: "Corner Shop",
  amount: 80_000_000,
  share: 1,
});

function period(month: string | null, rows: ReportRow[]): SpendingPeriod {
  return {
    month,
    spent: rows.reduce((sum, r) => sum + r.amount, 0),
    rows,
    rest: null,
  };
}

const salary = row({
  merchant: "acme",
  name: "Acme Ltd",
  amount: 350_000_000,
  share: 1,
});

function flow(month: string | null, more: Partial<FlowPeriod>): FlowPeriod {
  const { income = 0, spent = 0 } = more;
  return {
    month,
    income,
    spent,
    left: income - spent,
    kept: income > 0 ? (income - spent) / income : null,
    spent_a_day: 4_000_000,
    rows: income > 0 ? [salary] : [],
    rest: null,
    ...more,
  };
}

const worth = (
  month: string,
  gt: number | null,
  more: Partial<NetWorthMonth> = {},
): NetWorthMonth => ({
  month,
  total: gt,
  have: Math.max(gt ?? 0, 0),
  overdrawn: Math.min(gt ?? 0, 0),
  change: null,
  accounts: gt === null ? [] : [{ account_id: "gt", balance: gt }],
  ...more,
});

const netflix: ReportRepeat = {
  transaction_id: "t9",
  name: "Netflix",
  emoji: "📺",
  amount: 5_500_000,
  type: "debit",
  frequency: "monthly",
  next_due: "2027-01-16",
  ends_on: null,
  account_name: "Savings",
};

let overview: ReflectOverview;
let flows: FlowReport;
let worths: NetWorthMonth[];
let ages: (number | null)[];
let accounts: Account[];
let unsorted: number;
let asked: URLSearchParams[];
let listed: URLSearchParams[];
let paid: URLSearchParams[];

beforeEach(async () => {
  resetRouter();
  queryClient.clear();
  asked = [];
  listed = [];
  paid = [];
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
    net_worth: worth(THIS, 400_000_000, { change: -25_000_000 }),
    age_of_money: { month: THIS, days: 28, change: 5 },
    payments_left: 0,
    repeats: { out_a_month: 5_500_000, in_a_month: 0, repeats: [netflix] },
    first_month: LAST,
  };
  flows = {
    months: [
      ...[-5, -4, -3, -2].map((n) => flow(addMonths(THIS, n), {})),
      flow(LAST, { income: 200_000_000, spent: 230_000_000 }),
      flow(THIS, { income: 350_000_000, spent: 80_000_000 }),
    ],
    whole: flow(null, { income: 550_000_000, spent: 310_000_000 }),
    first_month: LAST,
    average: { income: 200_000_000, spent: 230_000_000, left: -30_000_000 },
  };
  worths = [
    worth(addMonths(THIS, -2), null),
    worth(LAST, 425_000_000),
    worth(THIS, 400_000_000, {
      change: -25_000_000,
      accounts: [
        { account_id: "gt", balance: 390_000_000 },
        { account_id: "opay", balance: 10_000_000 },
      ],
    }),
  ];
  ages = [null, 0, 28];
  unsorted = 0;
  accounts = [
    { id: "gt", name: "Savings", institution: "GTBank" },
    {
      id: "opay",
      name: "OPay",
      institution: "OPay",
      reads_statements: true,
      statement_reading: false,
    },
  ] as Account[];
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
        created_at: "2026-01-01T09:00:00Z",
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/accounts", ({ response }) =>
      response(200).json(accounts),
    ),
    api.get("/plans/{plan_id}/review/history/count", ({ response }) =>
      response(200).json({ count: unsorted }),
    ),
    api.get("/plans/{plan_id}/budget", ({ response }) =>
      response(200).json(budget(THIS)),
    ),
    api.get("/plans/{plan_id}/reports/overview", ({ response }) =>
      response(200).json(overview),
    ),
    api.get(
      "/plans/{plan_id}/reports/income-and-spending",
      ({ request, response }) => {
        asked.push(new URL(request.url).searchParams);
        return response(200).json(flows);
      },
    ),
    api.get("/plans/{plan_id}/reports/net-worth", ({ response }) =>
      response(200).json({
        months: worths,
        first_month: worths.find((m) => m.total !== null)?.month ?? null,
      }),
    ),
    api.get("/plans/{plan_id}/reports/age-of-money", ({ response }) =>
      response(200).json({
        months: ages.map((days, i) => ({
          month: addMonths(THIS, i - ages.length + 1),
          days,
          change: days ? days - (ages[i - 1] ?? 0) : null,
        })),
        first_month: ages.some((days) => days !== null) ? LAST : null,
        payments_left: 4,
      }),
    ),
    api.get("/plans/{plan_id}/reports/repeats", ({ response }) =>
      response(200).json(overview.repeats),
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
      "/plans/{plan_id}/reports/income/transactions",
      ({ request, response }) => {
        paid.push(new URL(request.url).searchParams);
        return response(200).json({
          items: [
            {
              id: "t2",
              account_id: "gt",
              date: new Date().toISOString(),
              amount: 350_000_000,
              narration: "Salary",
              display_name: "Salary",
              type: "credit",
              category_id: null,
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

  test("each report's card says its figure and opens it", async () => {
    const before = shortMonthName(parseMonth(LAST).index);
    await show(<ReflectScreen />);
    await screen.findByTestId("this-month");
    for (const [card, says] of [
      ["net-worth-card", `Down ₦25,000.00 since ${before}₦400,000.00`],
      ["age-card", `Up 5 days since ${before}28 days`],
      ["repeats-card", "Next is Netflix on 16 Jan₦5,500.00"],
    ]) {
      expect(screen.getByTestId(card)).toHaveTextContent(says, {
        exact: false,
      });
    }
    for (const card of [
      "this-month",
      "net-worth-card",
      "age-card",
      "repeats-card",
    ]) {
      await fireEvent.press(screen.getByTestId(card));
    }
    expect(router.calls.map(([, href]) => href)).toEqual([
      "/income-and-spending",
      "/net-worth",
      "/age-of-money",
      "/repeats",
    ]);
  });

  test("a report with nothing to say yet says when, or stays away", async () => {
    overview = {
      ...overview,
      net_worth: null,
      age_of_money: { month: THIS, days: null, change: null },
      payments_left: 4,
      repeats: { out_a_month: 0, in_a_month: 0, repeats: [] },
    };
    await show(<ReflectScreen />);
    expect(await screen.findByTestId("age-card")).toHaveTextContent(
      "Shows after 4 more payments",
      { exact: false },
    );
    expect(screen.queryByTestId("net-worth-card")).toBeNull();
    expect(screen.queryByTestId("repeats-card")).toBeNull();
  });

  test("says so before there are any transactions", async () => {
    overview = { ...overview, first_month: null };
    await show(<ReflectScreen />);
    expect(await screen.findByText("Nothing here yet")).toBeTruthy();
    expect(screen.queryByTestId("spending-card")).toBeNull();
    // A statement could fill it.
    expect(await screen.findByTestId("further-back")).toBeTruthy();
  });
});

describe("Seeing further back", () => {
  const update = {
    id: "u1",
    trigger_type: "statement_processed",
    kind: "update",
    title: "Statement imported",
    message: "Your OPay statement: 212 added.",
    context: {
      nudge_type: "statement_processed",
      screen: "accounts",
      account_id: "opay",
    },
    is_opened: false,
    is_dismissed: false,
    created_at: new Date().toISOString(),
  } as Nudge;

  test("offers to read a statement, and says how it went", async () => {
    jest
      .mocked(File.pickFileAsync)
      .mockResolvedValue({ canceled: false, result: {} } as never);
    server.use(
      api.post("/plans/{plan_id}/uploads/statement", ({ response }) => {
        accounts[1] = { ...accounts[1]!, statement_reading: true };
        return response(202).json({ account_id: "opay" });
      }),
      api.get("/nudges", ({ response }) =>
        response(200).json({ nudges: [update], next_cursor: null }),
      ),
      api.post("/nudges/{nudge_id}/open", ({ response }) =>
        response(200).json(update),
      ),
    );
    await show(<ReflectScreen />);
    await fireEvent.press(await screen.findByTestId("further-back"));
    expect(await screen.findByText("Reading your statement…")).toBeTruthy();

    // It brought enough to show, and still says so.
    accounts[1] = { ...accounts[1]!, statement_reading: false };
    overview = { ...overview, first_month: addMonths(THIS, -11) };
    await waitFor(
      () =>
        expect(screen.getByTestId("further-back")).toHaveTextContent(
          "See further backYour OPay statement: 212 added.",
        ),
      { timeout: 4500 },
    );
  }, 10_000);

  test("says when the statement can't be taken", async () => {
    jest
      .mocked(File.pickFileAsync)
      .mockResolvedValue({ canceled: false, result: {} } as never);
    const detail = "This statement is for ••1234. Add that account first.";
    server.use(
      api.post("/plans/{plan_id}/uploads/statement", ({ response }) =>
        response.untyped(Response.json({ detail }, { status: 404 })),
      ),
    );
    await show(<ReflectScreen />);
    await fireEvent.press(await screen.findByTestId("further-back"));
    expect(await screen.findByText(detail)).toBeTruthy();
  });

  test.each([
    ["three months are there", () => (overview = threeMonths())],
    [
      "no account's bank sends one MoniMata reads",
      () => (accounts = accounts.slice(0, 1)),
    ],
  ])("isn't offered when %s", async (_, given) => {
    given();
    await show(<ReflectScreen />);
    await screen.findByTestId("this-month");
    await settleQueries(queryClient);
    expect(screen.queryByTestId("further-back")).toBeNull();
  });

  const threeMonths = () => ({ ...overview, first_month: addMonths(THIS, -2) });
});

test("the Reflect tab opens with sorting history, while there's any to sort", async () => {
  unsorted = 1;
  await show(<ReflectScreen />);
  expect(await screen.findByTestId("sort-history")).toHaveTextContent(
    /Sort 1 past transaction/,
  );
  await fireEvent.press(screen.getByTestId("sort-history"));
  expect(router.calls).toEqual([["push", "/sort-history"]]);
});

describe("Spending", () => {
  test("leads to sorting history, while there's any to sort", async () => {
    unsorted = 124;
    await show(<SpendingScreen />);
    const row = await screen.findByTestId("sort-history");
    expect(row).toHaveTextContent(
      "Sort 124 past transactionsSee where your money went before you started here",
    );
    await fireEvent.press(row);
    expect(router.calls).toEqual([["push", "/sort-history"]]);
  });

  test("says nothing of history that's sorted", async () => {
    await show(<SpendingScreen />);
    await screen.findByTestId("report-period");
    await settleQueries(queryClient);
    expect(screen.queryByTestId("sort-history")).toBeNull();
  });

  test("opens on this month, and a tap on a bar changes the figures", async () => {
    await show(<SpendingScreen />);
    expect(await screen.findByTestId("report-period")).toHaveTextContent(
      `${thisMonth} so far`,
    );
    expect(screen.getByTestId("report-figure")).toHaveTextContent("₦80,000.00");
    expect(screen.getByTestId("report-average")).toHaveTextContent(
      "Monthly average₦45,000.00",
    );
    expect(screen.getByTestId("report-none")).toHaveTextContent(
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
    expect(screen.queryByTestId("report-none")).toBeNull();

    // Again: every month together.
    await fireEvent.press(screen.getByTestId(`report-chart-${LAST}`));
    expect(screen.getByTestId("report-period")).toHaveTextContent(/ to /);
  });

  test("goes further back, and by merchant", async () => {
    await show(<SpendingScreen />);
    await screen.findByTestId("report-rent");
    expect(asked.at(-1)?.get("months")).toBe("6");
    await fireEvent.press(screen.getByRole("tab", { name: "All" }));
    await fireEvent.press(screen.getByTestId("by-merchant"));
    await fireEvent.press(await screen.findByTestId("report-corner shop"));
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
    await screen.findByTestId("report-rent");
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    await fireEvent.press(screen.getByTestId("filter-rent"));
    await fireEvent.press(screen.getByTestId("filter-gt"));
    await fireEvent.press(screen.getByTestId("filter-none"));
    await fireEvent.press(screen.getByTestId("filter-apply"));
    expect(screen.getByTestId("report-scope")).toHaveTextContent(
      "2 categories · Savings",
    );
    await settleQueries(queryClient);
    const query = asked.at(-1);
    expect(query?.getAll("category_id")).toEqual(["rent"]);
    expect(query?.getAll("account_id")).toEqual(["gt"]);
    expect(query?.get("uncategorised")).toBe("true");
    expect(screen.getByRole("button", { name: "Filter, on" })).toBeTruthy();

    await fireEvent.press(screen.getByTestId("report-clear"));
    expect(screen.queryByTestId("report-scope")).toBeNull();
  });

  test("a category's row keeps the accounts, not the other categories", async () => {
    await show(<SpendingScreen />);
    await screen.findByTestId("report-rent");
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    await fireEvent.press(screen.getByTestId("filter-gt"));
    await fireEvent.press(screen.getByTestId("filter-apply"));
    await settleQueries(queryClient);
    await fireEvent.press(screen.getByTestId("report-none"));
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

  await fireEvent.press(screen.getByTestId(`report-chart-${THIS}`));
  await settleQueries(queryClient);
  // From the first month with anything in it.
  expect(listed.at(-1)?.get("first")).toBe(LAST);
  expect(listed.at(-1)?.get("last")).toBe(THIS);
});

test("a report with amounts has the eye in its header", async () => {
  await show(<SpendingScreen />);
  await screen.findByText("₦80,000.00");
  await fireEvent.press(screen.getByRole("button", { name: "Hide amounts" }));
  expect(screen.queryByText(/₦\d/)).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Show amounts" }));
  expect(screen.getByText("₦80,000.00")).toBeTruthy();
  await screen.unmount();

  // Its figures are days.
  await show(<AgeOfMoneyScreen />);
  await screen.findByTestId("report-figure");
  expect(screen.queryByRole("button", { name: "Hide amounts" })).toBeNull();
});

describe("Income and spending", () => {
  test("says what was left over, and what a month comes to", async () => {
    await show(<IncomeAndSpendingScreen />);
    expect(await screen.findByTestId("report-income")).toHaveTextContent(
      "Income₦350,000.00",
    );
    expect(screen.getByTestId("report-left")).toHaveTextContent(
      "Left over77% of your income₦270,000.00",
    );
    expect(screen.getByTestId("report-spent")).toHaveTextContent(
      "Spending₦4,000.00 a day₦80,000.00",
    );
    expect(screen.getByTestId("report-verdict")).toHaveTextContent(
      "On average, you're spending more than you make.",
    );

    await fireEvent.press(screen.getByTestId(`report-chart-${LAST}`));
    expect(screen.getByTestId("report-left")).toHaveTextContent(
      "Left over−₦30,000.00",
    );
  });

  test("a payer's row opens what they paid", async () => {
    await show(<IncomeAndSpendingScreen />);
    await fireEvent.press(await screen.findByTestId("report-acme"));
    expect(router.calls.at(-1)?.[1]).toMatchObject({
      pathname: "/income-and-spending/from",
      params: { name: "Acme Ltd", merchant: "acme", month: THIS },
    });
  });

  test("a filter by category leaves out what's left over", async () => {
    await show(<IncomeAndSpendingScreen />);
    await screen.findByTestId("report-left");
    await fireEvent.press(screen.getByRole("button", { name: "Filter" }));
    await fireEvent.press(screen.getByTestId("filter-rent"));
    await fireEvent.press(screen.getByTestId("filter-apply"));
    await settleQueries(queryClient);
    expect(asked.at(-1)?.getAll("category_id")).toEqual(["rent"]);
    for (const id of ["report-left", "report-verdict"]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.getByText(/^Income has no category/)).toBeTruthy();
  });

  test("one payer's months, and what they paid", async () => {
    router.params = paramsOf({
      name: "Acme Ltd",
      range: "6",
      month: THIS,
      scope: {
        accountIds: [],
        categoryIds: [],
        uncategorised: false,
        merchant: "acme",
      },
    }) as Record<string, string>;
    await show(<IncomeFromScreen />);
    expect(await screen.findByText("Salary")).toBeTruthy();
    expect(screen.getByTestId("report-figure")).toHaveTextContent(
      "₦350,000.00",
    );
    expect(paid.at(-1)?.get("merchant")).toBe("acme");
    expect(paid.at(-1)?.get("first")).toBe(THIS);
  });
});

describe("Net worth", () => {
  const before = shortMonthName(parseMonth(LAST).index);

  test("is what the accounts hold now, and what that changed by", async () => {
    await show(<NetWorthScreen />);
    expect(await screen.findByTestId("report-period")).toHaveTextContent("Now");
    expect(screen.getByTestId("report-figure")).toHaveTextContent(
      "₦400,000.00",
    );
    expect(screen.getByTestId("report-change")).toHaveTextContent(
      `Down ₦25,000.00 since the end of ${before}`,
    );
    // Nobody is overdrawn, so the bars say it all.
    expect(screen.queryByText("Overdrawn")).toBeNull();
    await fireEvent.press(await screen.findByTestId("net-worth-opay"));
    expect(router.calls.at(-1)?.[1]).toMatchObject({ params: { id: "opay" } });
  });

  test("an earlier month says which accounts it doesn't know", async () => {
    await show(<NetWorthScreen />);
    await fireEvent.press(await screen.findByTestId(`report-chart-${LAST}`));
    expect(screen.getByTestId("report-period")).toHaveTextContent(
      `End of ${longMonthLabel(LAST)}`,
    );
    expect(screen.queryByTestId("report-change")).toBeNull();
    expect(await screen.findByTestId("net-worth-opay")).toHaveTextContent(
      // After its bank's initials.
      /OPayNot known$/,
    );
    // Months don't add up, so letting it go is now again.
    await fireEvent.press(screen.getByTestId(`report-chart-${LAST}`));
    expect(screen.getByTestId("report-period")).toHaveTextContent("Now");
  });

  test("an overdrawn month tells what there is from what's owed", async () => {
    worths[1] = worth(LAST, -64_500_000);
    await show(<NetWorthScreen />);
    await fireEvent.press(await screen.findByTestId(`report-chart-${LAST}`));
    expect(screen.getByText("You have")).toBeTruthy();
    expect(screen.getByText("Overdrawn")).toBeTruthy();
    expect(screen.getByTestId("report-figure")).toHaveTextContent(
      "−₦64,500.00",
    );
  });

  test("has nothing to add up before there's a balance", async () => {
    worths = [worth(THIS, null)];
    await show(<NetWorthScreen />);
    expect(await screen.findByText("Nothing to add up yet")).toBeTruthy();
  });
});

describe("Age of money", () => {
  test("tells no days from days that aren't known", async () => {
    await show(<AgeOfMoneyScreen />);
    expect(await screen.findByTestId("report-figure")).toHaveTextContent(
      "28 days",
    );
    expect(screen.getByTestId("report-change")).toHaveTextContent(
      /^Up 28 days since the end of /,
    );
    // A sliver for no days, and none for the month before there was an age.
    expect(
      screen.getAllByTestId("report-chart-bar", {
        includeHiddenElements: true,
      }),
    ).toHaveLength(2);
    await fireEvent.press(screen.getByTestId(`report-chart-${LAST}`));
    expect(screen.getByTestId("report-figure")).toHaveTextContent("0 days");
  });

  test("says how many payments it still needs", async () => {
    ages = [null];
    await show(<AgeOfMoneyScreen />);
    expect(
      await screen.findByText(
        "Your age of money shows here after 4 more payments.",
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("report-chart")).toBeNull();
  });
});

describe("Repeats", () => {
  test("lists what repeats, and opens its latest transaction", async () => {
    await show(<RepeatsScreen />);
    expect(await screen.findByTestId("repeats-out")).toHaveTextContent(
      "Goes out each month₦5,500.00",
    );
    await fireEvent.press(
      screen.getByRole("button", {
        name: /^Netflix, .*Every month, next on 16 Jan$/,
      }),
    );
    expect(router.calls).toEqual([
      ["push", { pathname: "/transaction/[id]", params: { id: "t9" } }],
    ]);
  });

  test("says how to make one", async () => {
    overview.repeats = { out_a_month: 0, in_a_month: 0, repeats: [] };
    await show(<RepeatsScreen />);
    expect(await screen.findByText("Nothing repeats yet")).toBeTruthy();
  });
});
