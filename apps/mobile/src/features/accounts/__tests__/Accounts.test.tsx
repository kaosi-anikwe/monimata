// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  Account,
  HeldAlertGroup,
  Nudge,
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

import { kindOf } from "@/features/transactions/describe";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { setUpNotifications } from "@/lib/notifications/push";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { showsWhileOpen } from "@/test/notifications";
import { resetRouter, router } from "@/test/router";
import {
  api,
  budgetFor,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { AccountDetailScreen } from "../screens/AccountDetailScreen";
import { AccountFormScreen } from "../screens/AccountFormScreen";
import { AccountsScreen } from "../screens/AccountsScreen";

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

function account(
  id: string,
  name: string,
  balance: number,
  more: Partial<Account> = {},
): Account {
  return {
    id,
    name,
    account_type: "savings",
    institution: "GTBank",
    bank_slug: "gtbank",
    logo_url: null,
    account_number_last4: "6789",
    currency: "NGN",
    balance,
    bank_balance: null,
    bank_balance_at: null,
    bank_difference: 0,
    start_date: "2026-12-01",
    note: null,
    reconciled_at: null,
    closed_at: null,
    exclude_from_net_worth: false,
    transaction_count: 2,
    created_at: "2026-12-01T09:00:00Z",
    ...more,
  };
}

function tx(
  id: string,
  narration: string,
  amount: number,
  more: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    account_id: "gt",
    date: new Date().toISOString(),
    amount,
    narration,
    type: amount < 0 ? "debit" : "credit",
    balance_after: null,
    category_id: null,
    memo: null,
    is_split: false,
    source: "manual",
    recurrence_id: null,
    transfer_id: null,
    splits: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    categorization_source: null,
    category_confidence: 0,
    ...more,
  } as Transaction;
}

let accounts: Account[] = [];
let posted: unknown[] = [];
let types: string[] = [];
/** The user's Updates, newest first, and which were marked read. */
let updates: Nudge[] = [];
/** What each account has from before the plan, without a category. */
let toSort: Record<string, number> = {};
let opened: string[] = [];

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  posted = [];
  types = [];
  updates = [];
  toSort = {};
  opened = [];
  accounts = [
    account("gt", "Salary", 300_000_000),
    account("cash", "Wallet", 100_000_000, {
      account_type: "cash",
      institution: "Cash",
      bank_slug: null,
      account_number_last4: null,
    }),
  ];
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
    api.get("/nudges", ({ response }) =>
      response(200).json({ nudges: updates, next_cursor: null }),
    ),
    api.post("/nudges/{nudge_id}/open", ({ params, response }) => {
      opened.push(params.nudge_id);
      return response(200).json(updates[0]!);
    }),
    api.get("/plans/{plan_id}/review/history/count", ({ query, response }) =>
      response(200).json({ count: toSort[query.get("account_id") ?? ""] ?? 0 }),
    ),
    api.get("/plans/{plan_id}/accounts", ({ response }) =>
      response(200).json(accounts),
    ),
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budgetFor(query.get("month") ?? "2026-12")),
    ),
    api.get("/accounts/supported-banks", ({ response }) =>
      response(200).json([
        { slug: "gtbank", name: "GTBank", channels: ["email"], logo_url: null },
      ]),
    ),
    api.post("/plans/{plan_id}/accounts", async ({ request, response }) => {
      const body = await request.json();
      posted.push(body);
      const made = account("new", body.name, body.balance ?? 0, {
        account_type: body.account_type,
      });
      accounts = [...accounts, made];
      return response(201).json(made);
    }),
    api.post(
      "/plans/{plan_id}/accounts/{account_id}/reconcile",
      async ({ request, response }) => {
        posted.push(await request.json());
        return response(200).json({ delta: 0, transaction_id: null });
      },
    ),
    api.get("/plans/{plan_id}/transactions", ({ query, response }) => {
      const type = query.get("type") ?? "debit";
      types.push(type);
      const all = [
        tx("t1", "SHOPRITE LEKKI", -1_500_000),
        tx("t2", "Salary December", 250_000_000),
      ];
      const items = all.filter((t) => type === "all" || t.type === type);
      return response(200).json({
        items,
        total: items.length,
        page: 1,
        limit: 30,
      });
    }),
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

test("shows net worth, each account, and an account's share when its segment is tapped", async () => {
  await show(<AccountsScreen />);
  expect(await screen.findByText("Salary")).toBeTruthy();
  expect(screen.getByTestId("net-worth-amount")).toHaveTextContent(
    "₦400,000.00",
  );
  await fireEvent.press(screen.getByTestId("net-worth-segment-gt"));
  expect(screen.getByTestId("net-worth-picked")).toHaveTextContent(
    "Salary · 75%",
  );
  await fireEvent.press(screen.getByTestId("account-cash"));
  expect(router.calls).toContainEqual([
    "push",
    { pathname: "/account/[id]", params: { id: "cash" } },
  ]);
  // Its figure opens how it changed.
  await fireEvent.press(screen.getByTestId("net-worth-open"));
  expect(router.calls.at(-1)).toEqual(["push", "/net-worth"]);
});

test("with no accounts, offers to add the first", async () => {
  accounts = [];
  await show(<AccountsScreen />);
  expect(await screen.findByText("Add your first account")).toBeTruthy();
  expect(screen.queryByTestId("net-worth-bar")).toBeNull();
});

test("adds a cash account and says where its money went", async () => {
  router.params = { kind: "cash" };
  await show(<AccountFormScreen />);
  await fireEvent.changeText(
    screen.getByTestId("account-form-balance"),
    "15,000",
  );
  await fireEvent.press(screen.getByTestId("account-form-save"));
  expect(await screen.findByTestId("account-added")).toBeTruthy();
  expect(posted).toEqual([
    expect.objectContaining({
      name: "Cash",
      account_type: "cash",
      currency: "NGN",
      balance: 15_000_000,
    }),
  ]);
  expect(screen.getByText(/is now in Ready to Assign/)).toBeTruthy();
});

test("a bank account needs its ten-digit number", async () => {
  router.params = { kind: "bank", slug: "gtbank", institution: "GTBank" };
  await show(<AccountFormScreen />);
  await fireEvent.changeText(
    screen.getByTestId("account-form-number"),
    "01234",
  );
  expect(screen.getByTestId("account-form-save")).toBeDisabled();
  expect(screen.getByText("Account numbers have 10 digits")).toBeTruthy();
  await fireEvent.changeText(
    screen.getByTestId("account-form-number"),
    "0123456789",
  );
  expect(screen.getByTestId("account-form-save")).toBeEnabled();
});

describe("an account in another currency", () => {
  const pickDollars = async () => {
    router.params = { kind: "cash" };
    await show(<AccountFormScreen />);
    await fireEvent.press(screen.getByTestId("account-form-currency"));
    await fireEvent.changeText(screen.getByLabelText("Search"), "USD");
    await fireEvent.press(screen.getByLabelText(/, USD$/));
    expect(screen.getByTestId("account-form-save")).toBeDisabled();
  };

  test("leads to a new plan in it", async () => {
    await pickDollars();
    expect(screen.getByText("Open a plan in USD")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("account-form-other-plan"));
    expect(router.calls).toEqual([
      ["push", { pathname: "/new-plan", params: { currency: "USD" } }],
    ]);
  });

  test("switches to the plan the user has in it", async () => {
    const plan = (id: string, name: string, currency: string) => ({
      id,
      name,
      currency,
      role: "owner" as const,
      member_count: 1,
      owner_name: "Ada Obi",
      is_locked: false,
      created_at: "2026-01-01T09:00:00Z",
    });
    server.use(
      api.get("/plans", ({ response }) =>
        response(200).json([
          plan(PLAN_ID, "My plan", "NGN"),
          plan("plan-2", "Travel", "USD"),
        ]),
      ),
      api.get("/plans/{plan_id}", ({ params, response }) =>
        response(200).json({
          ...(params.plan_id === PLAN_ID
            ? plan(PLAN_ID, "My plan", "NGN")
            : plan("plan-2", "Travel", "USD")),
          has_transactions: false,
          members: [],
        }),
      ),
    );
    await pickDollars();
    expect(await screen.findByText("Switch to Travel")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("account-form-other-plan"));
    expect(useSession.getState().planId).toBe("plan-2");
    // The form stays, and the account can be added.
    expect(router.calls).toEqual([]);
    await waitFor(() =>
      expect(screen.getByTestId("account-form-save")).toBeEnabled(),
    );
    expect(screen.queryByTestId("account-form-other-plan")).toBeNull();
  });
});

test("account detail shows the bank's word, and filters money in", async () => {
  accounts[0] = account("gt", "Salary", 300_000_000, {
    bank_balance: 310_000_000,
    bank_balance_at: new Date().toISOString(),
    bank_difference: 10_000_000,
  });
  router.params = { id: "gt" };
  await show(<AccountDetailScreen />);
  expect(await screen.findByTestId("account-off")).toHaveTextContent(
    "GTBank says ₦310,000.00. Some alerts haven’t arrived.Reconcile",
  );
  expect(await screen.findByText("SHOPRITE LEKKI")).toBeTruthy();
  expect(screen.getByText("To review")).toBeTruthy();
  await fireEvent.press(screen.getByText("In"));
  await waitFor(() => expect(screen.queryByText("SHOPRITE LEKKI")).toBeNull());
  expect(screen.getByText("Salary December")).toBeTruthy();
  expect(types).toContain("credit");
});

const PDF = { name: "may.pdf" };

/** A bank whose statements MoniMata reads, ₦10,000 away from its last alert. */
function statementAccount(more: Partial<Account> = {}) {
  accounts[0] = account("gt", "Salary", 300_000_000, {
    institution: "OPay",
    bank_slug: "opay",
    reads_statements: true,
    bank_balance: 310_000_000,
    bank_balance_at: new Date().toISOString(),
    bank_balance_from: "alert",
    bank_difference: 10_000_000,
    ...more,
  });
  router.params = { id: "gt" };
}

/** The Update about a statement that was read, `age` seconds ago. */
function statementUpdate(message: string, id: string, age = 0): Nudge {
  return {
    id,
    trigger_type: "statement_processed",
    kind: "update",
    title: "Statement imported",
    message,
    context: {
      nudge_type: "statement_processed",
      screen: "accounts",
      account_id: "gt",
    },
    is_opened: false,
    is_dismissed: false,
    created_at: new Date(Date.now() - age * 1000).toISOString(),
  };
}

test("an account offers sorting what came from before the plan", async () => {
  statementAccount();
  toSort = { gt: 42, cash: 7 };
  await show(<AccountDetailScreen />);
  expect(await screen.findByTestId("sort-history")).toHaveTextContent(
    /Sort 42 past transactions/,
  );
  await fireEvent.press(screen.getByTestId("sort-history"));
  expect(router.calls).toEqual([["push", "/sort-history"]]);
});

test("a statement is sent, read in the background, then what it added shows", async () => {
  statementAccount();
  jest
    .mocked(File.pickFileAsync)
    .mockResolvedValue({ canceled: false, result: PDF } as never);
  let budgets = 0;
  updates = [statementUpdate("Your OPay statement: 1 added.", "old", 3600)];
  server.use(
    api.post("/plans/{plan_id}/uploads/statement", ({ response }) => {
      accounts[0] = { ...accounts[0]!, statement_reading: true };
      return response(202).json({ account_id: "gt" });
    }),
  );
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "invalidate")
      budgets += 1;
  });
  await show(<AccountDetailScreen />);
  expect(await screen.findByTestId("account-off")).toHaveTextContent(
    /OPay says ₦310,000.00\. Some alerts haven’t arrived, and your next statement will add them\./,
  );
  await fireEvent.press(screen.getByTestId("account-off-upload"));
  expect(await screen.findByText("Reading your statement…")).toBeTruthy();
  expect(
    screen.queryByRole("menuitem", { name: "Upload statement" }),
  ).toBeNull();

  // The page says how it went, so the push about it doesn't show over it.
  setUpNotifications();
  const push = { user_id: ada.id, trigger_type: "statement_processed" };
  expect(await showsWhileOpen({ ...push, account_id: "gt" })).toBe(false);
  expect(await showsWhileOpen({ ...push, account_id: "cash" })).toBe(true);

  const before = budgets;
  updates.unshift(
    statementUpdate("Your OPay statement: 12 added, 85 already here.", "new"),
  );
  accounts[0] = {
    ...accounts[0]!,
    statement_reading: false,
    bank_difference: 0,
    bank_balance_from: "statement",
  };
  // It looks again by itself.
  await waitFor(
    () => expect(screen.queryByText("Reading your statement…")).toBeNull(),
    { timeout: 4500 },
  );
  expect(screen.getByText("Your last statement ended on")).toBeTruthy();
  expect(budgets).toBeGreaterThan(before);
  expect(
    await screen.findByText("Your OPay statement: 12 added, 85 already here."),
  ).toBeTruthy();
  await waitFor(() => expect(opened).toEqual(["new"]));
}, 10_000);

test("a short statement is read before the account says so", async () => {
  statementAccount();
  jest
    .mocked(File.pickFileAsync)
    .mockResolvedValue({ canceled: false, result: PDF } as never);
  server.use(
    api.post("/plans/{plan_id}/uploads/statement", ({ response }) => {
      updates = [
        {
          ...statementUpdate("We couldn't read your OPay statement.", "bad"),
          trigger_type: "statement_failed",
        },
      ];
      return response(202).json({ account_id: "gt" });
    }),
  );
  await show(<AccountDetailScreen />);
  await fireEvent.press(await screen.findByTestId("account-off-upload"));
  expect(
    await screen.findByText("We couldn't read your OPay statement."),
  ).toBeTruthy();
});

test("a statement for another account says whose it is", async () => {
  statementAccount();
  jest
    .mocked(File.pickFileAsync)
    .mockResolvedValue({ canceled: false, result: PDF } as never);
  server.use(
    api.post("/plans/{plan_id}/uploads/statement", ({ response }) =>
      response.untyped(
        Response.json(
          { detail: "This statement is for ••1234, not this account." },
          { status: 409 },
        ),
      ),
    ),
  );
  await show(<AccountDetailScreen />);
  await screen.findByTestId("account-balance");
  await fireEvent.press(
    screen.getByRole("menuitem", { name: "Upload statement" }),
  );
  expect(
    await screen.findByText("This statement is for ••1234, not this account."),
  ).toBeTruthy();
});

test("after a statement, only reconciling can settle a difference", async () => {
  statementAccount({ bank_balance_from: "statement" });
  await show(<AccountDetailScreen />);
  expect(await screen.findByTestId("account-off")).toHaveTextContent(
    /Your last statement ended on ₦310,000.00, and MoniMata had a different balance then\./,
  );
  expect(screen.queryByTestId("account-off-upload")).toBeNull();
  expect(screen.getByTestId("account-off-reconcile")).toBeTruthy();
});

test("a transaction from before the starting balance says so", () => {
  const old = tx("old", "Transfer from ADA", 10_000_000, { counts: false });
  expect(kindOf(old, undefined).label).toBe("Before starting balance");
  expect(kindOf({ ...old, counts: true }, undefined).label).toBe(
    "Ready to Assign",
  );
});

test("reconciling with Yes records the balance as it is", async () => {
  router.params = { id: "gt" };
  await show(<AccountDetailScreen />);
  await screen.findByTestId("account-balance");
  await fireEvent.press(screen.getByRole("menuitem", { name: "Reconcile" }));
  await fireEvent.press(await screen.findByTestId("reconcile-yes"));
  await screen.findByText("SHOPRITE LEKKI");
  await waitFor(() => expect(posted).toContainEqual({ balance: 300_000_000 }));
});

const waitingOpay: HeldAlertGroup = {
  key: "unknown:opay:",
  reason: "unknown",
  bank_slug: "opay",
  bank_name: "OPay",
  logo_url: null,
  account_last4: "4321",
  accounts: [],
  count: 2,
  first_at: "2026-12-20T10:34:04Z",
  last_at: "2026-12-21T10:34:04Z",
  start_balance: 10_000_000,
  start_date: "2026-12-20",
};

test("asks to set alerts up, and lists alerts waiting for an account", async () => {
  accounts[0] = account("gt", "Salary", 300_000_000, {
    alerts: { state: "not_set_up", last_alert_at: null, quiet_days: null },
  });
  server.use(
    api.get("/alerts/held", ({ response }) =>
      response(200).json([waitingOpay]),
    ),
  );
  await show(<AccountsScreen />);
  expect(await screen.findByTestId("accounts-setup-alerts")).toBeTruthy();
  // The card asks once; the row doesn't repeat it.
  expect(screen.queryByText("Alerts not set up")).toBeNull();
  await fireEvent.press(await screen.findByText("OPay ••4321"));
  expect(screen.getByText("Not added yet · 2 alerts")).toBeTruthy();
  await fireEvent.press(await screen.findByTestId("held-add"));
  expect(router.calls).toContainEqual([
    "push",
    {
      pathname: "/add-account",
      params: expect.objectContaining({
        slug: "opay",
        fromAlerts: "1",
        last4: "4321",
        startBalance: "10000000",
      }),
    },
  ]);
});

const twoOpays: HeldAlertGroup = {
  ...waitingOpay,
  key: "ambiguous:opay:",
  reason: "ambiguous",
  account_last4: null,
  accounts: [
    { id: "o1", name: "OPay", last4: "1111", plan_id: PLAN_ID },
    { id: "o2", name: "OPay", last4: "2222", plan_id: PLAN_ID },
  ],
};

test("an update about waiting alerts opens them, to say which account", async () => {
  router.params = { held: twoOpays.key };
  let sent: unknown;
  server.use(
    api.get("/alerts/held", ({ response }) =>
      response(200).json([waitingOpay, twoOpays]),
    ),
    api.post("/alerts/held/assign", async ({ request, response }) => {
      sent = await request.json();
      return response(200).json({ added: 2 });
    }),
  );
  await show(<AccountsScreen />);
  // Both have the bank's name, so their numbers tell them apart.
  expect(await screen.findByText("OPay ••1111")).toBeTruthy();
  await fireEvent.press(screen.getByText("OPay ••2222"));
  await fireEvent.press(screen.getByTestId("held-assign"));
  await waitFor(() =>
    expect(sent).toEqual({ key: twoOpays.key, account_id: "o2" }),
  );
  expect(router.calls).toContainEqual(["setParams", { held: undefined }]);
});

test("an update about alerts already placed only opens Accounts", async () => {
  router.params = { held: "ambiguous:gtbank:" };
  server.use(
    api.get("/alerts/held", ({ response }) => response(200).json([twoOpays])),
  );
  await show(<AccountsScreen />);
  await waitFor(() =>
    expect(router.calls).toContainEqual(["setParams", { held: undefined }]),
  );
  expect(screen.queryByTestId("held-assign")).toBeNull();
});

test("an account from waiting alerts must end in their digits, and starts before them", async () => {
  router.params = {
    kind: "bank",
    slug: "opay",
    institution: "OPay",
    fromAlerts: "1",
    last4: "4321",
    startBalance: "10000000",
  };
  await show(<AccountFormScreen />);
  expect(screen.getByTestId("account-form-balance")).toHaveDisplayValue(
    "10,000",
  );
  expect(screen.getByText(/before the waiting alerts/)).toBeTruthy();
  await fireEvent.changeText(
    screen.getByTestId("account-form-number"),
    "8100000000",
  );
  expect(
    screen.getByText("The alerts are for an account ending in 4321"),
  ).toBeTruthy();
  expect(screen.getByTestId("account-form-save")).toBeDisabled();
  await fireEvent.changeText(
    screen.getByTestId("account-form-number"),
    "8100004321",
  );
  await fireEvent.press(screen.getByTestId("account-form-save"));
  expect(await screen.findByTestId("account-added")).toBeTruthy();
  expect(posted).toEqual([
    expect.objectContaining({
      account_number: "8100004321",
      from_alerts: true,
    }),
  ]);
});

test("account detail says when alerts went quiet, and a row shows it", async () => {
  accounts[0] = account("gt", "Salary", 300_000_000, {
    alerts: { state: "quiet", last_alert_at: null, quiet_days: 9 },
  });
  router.params = { id: "gt" };
  await show(<AccountDetailScreen />);
  expect(await screen.findByText("No alerts for 9 days")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("account-alerts-fix"));
  expect(router.calls).toContainEqual(["push", "/bank-alerts"]);
});

test("alerts with no account digits still start the account before them", async () => {
  router.params = {
    kind: "bank",
    slug: "opay",
    institution: "OPay",
    fromAlerts: "1",
    last4: "",
    startBalance: "10000000",
  };
  await show(<AccountFormScreen />);
  expect(screen.getByTestId("account-form-balance")).toHaveDisplayValue(
    "10,000",
  );
  await fireEvent.changeText(
    screen.getByTestId("account-form-number"),
    "8100000000",
  );
  await fireEvent.press(screen.getByTestId("account-form-save"));
  expect(await screen.findByTestId("account-added")).toBeTruthy();
  expect(posted).toEqual([expect.objectContaining({ from_alerts: true })]);
});

test("a starting balance below zero keeps its minus, and has to be changed", async () => {
  router.params = {
    kind: "bank",
    slug: "opay",
    institution: "OPay",
    fromAlerts: "1",
    last4: "",
    startBalance: "-5000000",
  };
  await show(<AccountFormScreen />);
  expect(screen.getByTestId("account-form-balance")).toHaveDisplayValue(
    "-5000",
  );
  expect(screen.getByText("Type an amount, like 25000")).toBeTruthy();
  await fireEvent.changeText(
    screen.getByTestId("account-form-number"),
    "8100000000",
  );
  expect(screen.getByTestId("account-form-save")).toBeDisabled();
});

describe("a new account whose statements can be read", () => {
  const added = async (more: Partial<Account>) => {
    server.use(
      api.post("/plans/{plan_id}/accounts", ({ response }) => {
        const made = account("new", "OPay", 0, {
          reads_statements: true,
          ...more,
        });
        accounts = [...accounts, made];
        return response(201).json(made);
      }),
    );
    router.params = { kind: "cash" };
    await show(<AccountFormScreen />);
    await fireEvent.changeText(
      screen.getByTestId("account-form-balance"),
      "15,000",
    );
    await fireEvent.press(screen.getByTestId("account-form-save"));
    await screen.findByTestId("account-added");
  };
  const alerts = { state: "not_set_up" } as Account["alerts"];

  test("offers to upload one beside the alerts, then shows its account", async () => {
    await added({ alerts });
    expect(screen.getByTestId("account-added-alerts")).toBeTruthy();
    jest
      .mocked(File.pickFileAsync)
      .mockResolvedValue({ canceled: false, result: PDF } as never);
    server.use(
      api.post("/plans/{plan_id}/uploads/statement", ({ response }) =>
        response(202).json({ account_id: "new" }),
      ),
    );
    await fireEvent.press(screen.getByTestId("account-added-statement"));
    await waitFor(() =>
      expect(router.calls.at(-1)?.[1]).toEqual({
        pathname: "/account/[id]",
        params: { id: "new" },
      }),
    );
  });

  test("stays when nothing was picked, and says what's wrong with a file", async () => {
    await added({});
    expect(screen.queryByTestId("account-added-alerts")).toBeNull();
    jest.mocked(File.pickFileAsync).mockResolvedValue({
      canceled: true,
      result: null,
    } as never);
    const calls = router.calls.length;
    await fireEvent.press(screen.getByTestId("account-added-statement"));
    expect(router.calls).toHaveLength(calls);

    jest
      .mocked(File.pickFileAsync)
      .mockResolvedValue({ canceled: false, result: PDF } as never);
    const detail = "This isn't a bank statement.";
    server.use(
      api.post("/plans/{plan_id}/uploads/statement", ({ response }) =>
        response.untyped(Response.json({ detail }, { status: 400 })),
      ),
    );
    await fireEvent.press(screen.getByTestId("account-added-statement"));
    expect(await screen.findByText(detail)).toBeTruthy();
  });
});
