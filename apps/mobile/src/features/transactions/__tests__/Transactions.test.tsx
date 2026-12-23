/**
 * Transactions: adding money out, in and between accounts, splitting,
 * editing only what changed, one transaction's detail, and the full list.
 */
import type {
  Account,
  Transaction,
  TransactionDetail,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { ReactElement } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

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

import { AddTransactionButton } from "../components/AddTransactionButton";
import { hush, useTransactionNotice } from "../notice";
import { AddTransactionScreen } from "../screens/AddTransactionScreen";
import { AllTransactionsScreen } from "../screens/AllTransactionsScreen";
import { EditTransactionScreen } from "../screens/EditTransactionScreen";
import { TransactionDetailScreen } from "../screens/TransactionDetailScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

function account(id: string, name: string, more: Partial<Account> = {}) {
  return {
    id,
    name,
    account_type: "savings",
    institution: "OPay",
    bank_slug: "opay",
    logo_url: null,
    currency: "NGN",
    balance: 300_000_000,
    closed_at: null,
    ...more,
  } as Account;
}

function tx(more: Partial<TransactionDetail> = {}): TransactionDetail {
  return {
    id: "t1",
    account_id: "opay",
    date: new Date(2026, 5, 10, 9, 15).toISOString(),
    amount: -10_000_000,
    narration: "Lunch",
    display_name: "Lunch",
    type: "debit",
    category_id: null,
    memo: null,
    is_split: false,
    source: "manual",
    recurrence_id: null,
    transfer_id: null,
    recorded_half: false,
    locked: false,
    counts: true,
    splits: [],
    other_half: null,
    ...more,
  } as TransactionDetail;
}

let accounts: Account[];
let one: TransactionDetail;
let matches: Transaction[];
/** Every change sent, as [method and route, body]. */
let sent: [string, unknown][];
let asked: URLSearchParams[];

const plan = "/plans/{plan_id}/transactions" as const;

beforeEach(async () => {
  resetRouter();
  queryClient.clear();
  useTransactionNotice.setState({ notice: null });
  accounts = [
    account("opay", "OPay"),
    account("gt", "GTBank", { institution: "GTBank", bank_slug: "gtbank" }),
  ];
  one = tx();
  matches = [];
  sent = [];
  asked = [];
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
      response(200).json(accounts),
    ),
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budget(query.get("month") ?? "2026-12")),
    ),
    api.get("/nudges", ({ response }) =>
      response(200).json({ nudges: [], next_cursor: null }),
    ),
    api.get(`${plan}/suggest-category`, ({ query, response }) =>
      response(200).json(
        /house/i.test(query.get("description") ?? "")
          ? {
              category_id: "rent",
              category_name: "Rent",
              confidence: 90,
              source: "keyword",
            }
          : null,
      ),
    ),
    api.get(plan, ({ request, response }) => {
      asked.push(new URL(request.url).searchParams);
      return response(200).json({ items: [one], total: 1, page: 1, limit: 30 });
    }),
    api.get(`${plan}/{tx_id}`, ({ response }) => response(200).json(one)),
    api.post(`${plan}/manual`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["add", body]);
      return response(201).json(
        tx({
          ...body,
          id: "new",
          amount: body.type === "debit" ? -body.amount : body.amount,
          category_id: body.category_id ?? null,
          is_split: !!body.splits,
          splits: [],
        } as Partial<TransactionDetail>),
      );
    }),
    api.post(`${plan}/transfers`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["transfer", body]);
      return response(201).json(
        tx({
          id: "new",
          amount: -body.amount,
          transfer_id: "pair",
          recorded_half: true,
        }),
      );
    }),
    api.patch(`${plan}/{tx_id}`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["edit", body]);
      one = { ...one, ...body, splits: one.splits } as TransactionDetail;
      return response(200).json(one);
    }),
    api.delete(`${plan}/{tx_id}`, ({ params, response }) => {
      sent.push(["delete", params.tx_id]);
      return response(204).empty();
    }),
    api.get(`${plan}/{tx_id}/transfer/matches`, ({ response }) =>
      response(200).json(matches),
    ),
    api.post(`${plan}/{tx_id}/transfer`, async ({ request, response }) => {
      sent.push(["mark", await request.json()]);
      one = {
        ...one,
        transfer_id: "pair",
        other_half: { id: "t2", account_id: "gt", recorded_half: true },
      };
      return response(200).json(one);
    }),
    api.delete(`${plan}/{tx_id}/transfer`, ({ response }) => {
      sent.push(["unmark", null]);
      one = { ...one, transfer_id: null, other_half: null };
      return response(200).json(one);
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
const type = async (id: string, text: string) =>
  fireEvent.changeText(await screen.findByTestId(id), text);
const press = async (id: string) =>
  fireEvent.press(await screen.findByTestId(id));
const notice = () => useTransactionNotice.getState().notice;

describe("Adding", () => {
  test("needs an amount and an account; the suggestion is saved with it", async () => {
    await show(<AddTransactionScreen />);
    expect(await screen.findByTestId("transaction-save")).toBeDisabled();
    await type("amount-input", "2500");
    expect(screen.getByTestId("amount-input")).toHaveProp("value", "2,500");
    expect(screen.getByTestId("transaction-save")).toBeDisabled();
    await press("transaction-account");
    await press("pick-account-opay");
    expect(screen.getByTestId("transaction-save")).toBeEnabled();

    await type("transaction-description", "House rent");
    expect(await screen.findByText(/Suggested from/)).toBeTruthy();
    await press("transaction-save");
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual([
      "add",
      expect.objectContaining({
        account_id: "opay",
        type: "debit",
        amount: 2_500_000,
        category_id: "rent",
        narration: "House rent",
        splits: null,
      }),
    ]);
    await waitFor(() =>
      expect(router.calls).toContainEqual(["back", undefined]),
    );
    await waitFor(() =>
      expect(notice()?.message).toMatch(
        /^₦2,500\.00 spent\. Rent has ₦.* left\.$/,
      ),
    );
  });

  test("money in goes to Ready to Assign; the last account is remembered", async () => {
    await show(<AddTransactionScreen />);
    await type("amount-input", "100");
    expect(await screen.findByText("OPay")).toBeTruthy();
    await fireEvent.press(screen.getByText("In"));
    expect(screen.getByText("Ready to Assign")).toBeTruthy();
    await press("transaction-save");
    await waitFor(() =>
      expect(notice()?.message).toBe(
        "₦100.00 received. It's in Ready to Assign.",
      ),
    );
    expect(sent[0]![1]).toMatchObject({ type: "credit", category_id: null });
  });

  test("a transfer can go to cash that has no account yet", async () => {
    router.params = { account: "opay" };
    await show(<AddTransactionScreen />);
    await type("amount-input", "5000");
    await fireEvent.press(screen.getByText("Transfer"));
    expect(screen.queryByTestId("transaction-category")).toBeNull();
    expect(screen.getByTestId("transaction-save")).toBeDisabled();
    await press("transaction-to");
    expect(screen.queryByTestId("pick-account-opay")).toBeNull();
    await press("pick-account-new-cash");
    await press("transaction-save");
    await waitFor(() =>
      expect(notice()?.message).toBe("₦5,000.00 moved to Cash."),
    );
    expect(sent).toEqual([
      [
        "transfer",
        expect.objectContaining({
          from_account_id: "opay",
          to_account_id: null,
          amount: 5_000_000,
        }),
      ],
    ]);
  });

  test("splits between categories, once nothing is left", async () => {
    router.params = { account: "opay" };
    await show(<AddTransactionScreen />);
    await type("amount-input", "5000");
    await press("transaction-category");
    await press("category-split");
    await press("split-category-0");
    await press("category-rent");
    await type("split-amount-0", "3000");
    expect(screen.getByTestId("split-left")).toHaveTextContent(
      "₦2,000.00 left to split",
    );
    expect(screen.getByTestId("transaction-save")).toBeDisabled();
    await press("split-category-1");
    await press("category-eating-out");
    await press("split-rest-1");
    expect(screen.getByTestId("split-left")).toHaveTextContent(
      "All of it is split",
    );
    await press("transaction-save");
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]![1]).toMatchObject({
      category_id: null,
      splits: [
        { category_id: "rent", amount: 3_000_000 },
        { category_id: "eating-out", amount: 2_000_000 },
      ],
    });
    await waitFor(() => expect(notice()).not.toBeNull());
  });

  test("with no accounts, asks for one first", async () => {
    accounts = [];
    await show(<AddTransactionScreen />);
    expect(await screen.findByText("Add an account first")).toBeTruthy();
  });

  test("the snackbar's Undo takes it back", async () => {
    await show(<AddTransactionButton categoryId="rent" />);
    await press("add-transaction");
    expect(router.calls).toEqual([
      ["push", { pathname: "/add-transaction", params: { category: "rent" } }],
    ]);
    await act(async () =>
      useTransactionNotice.setState({
        notice: { key: 99, message: "Added", added: tx({ id: "new" }) },
      }),
    );
    await press("transaction-snackbar-action");
    await waitFor(() => expect(sent).toEqual([["delete", "new"]]));
    expect(await screen.findByText("Undone")).toBeTruthy();
    await act(async () => hush(notice()!.key));
  });
});

describe("One transaction", () => {
  beforeEach(() => {
    router.params = { id: "t1" };
  });

  test("its category changes in place, and its memo when the user leaves it", async () => {
    await show(<TransactionDetailScreen />);
    expect(await screen.findByText("Added by hand")).toBeTruthy();
    await press("transaction-category");
    await press("category-rent");
    await waitFor(() =>
      expect(sent).toEqual([["edit", { category_id: "rent" }]]),
    );
    await type("transaction-memo", "With Tolu");
    await fireEvent(screen.getByTestId("transaction-memo"), "blur");
    await waitFor(() =>
      expect(sent.at(-1)).toEqual(["edit", { memo: "With Tolu" }]),
    );
  });

  test("one a statement confirmed says so, and has no Edit", async () => {
    one = tx({ locked: true, source: "bank_alert" });
    await show(<TransactionDetailScreen />);
    expect(
      await screen.findByText("Confirmed by your OPay statement"),
    ).toBeTruthy();
    expect(screen.queryByTestId("transaction-edit")).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeTruthy();
  });

  test("one MoniMata made points to Reconcile, with nothing to change", async () => {
    one = tx({ source: "system", narration: "Adjustment" });
    await show(<TransactionDetailScreen />);
    expect(await screen.findByText(/reconcile the account/)).toBeTruthy();
    expect(screen.queryByTestId("transaction-memo")).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
  });

  test("marks a transfer at once when it's clear which", async () => {
    await show(<TransactionDetailScreen />);
    await fireEvent.press(
      await screen.findByRole("menuitem", { name: "Mark as transfer" }),
    );
    await press("pick-account-gt");
    await waitFor(() => expect(sent).toEqual([["mark", { account_id: "gt" }]]));
    expect(await screen.findByText("Transferred to")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("menuitem", { name: "Not a transfer" }),
    );
    await waitFor(() => expect(sent.at(-1)).toEqual(["unmark", null]));
  });

  test("asks which when several could be the other half", async () => {
    matches = [
      tx({ id: "m1", amount: 10_000_000, display_name: "From OPay" }),
      tx({ id: "m2", amount: 10_000_000, display_name: "Refund" }),
    ];
    await show(<TransactionDetailScreen />);
    await fireEvent.press(
      await screen.findByRole("menuitem", { name: "Mark as transfer" }),
    );
    await press("pick-account-gt");
    expect(await screen.findByText("Which one in GTBank?")).toBeTruthy();
    expect(sent).toEqual([]);
    await press("transfer-match-m1");
    await waitFor(() =>
      expect(sent).toEqual([["mark", { account_id: "gt", match_id: "m1" }]]),
    );
  });

  test("deleting warns when the next statement would bring it back", async () => {
    accounts[0] = account("opay", "OPay", { reads_statements: true });
    await show(<TransactionDetailScreen />);
    await fireEvent.press(
      await screen.findByRole("menuitem", { name: "Delete" }),
    );
    expect(await screen.findByText(/it will come back/)).toBeTruthy();
    await press("delete-transaction-confirm");
    await waitFor(() => expect(sent).toEqual([["delete", "t1"]]));
    await waitFor(() =>
      expect(router.calls).toContainEqual(["back", undefined]),
    );
    expect(notice()?.message).toBe("Transaction deleted");
  });
});

describe("Editing", () => {
  test("sends only what changed", async () => {
    router.params = { id: "t1" };
    await show(<EditTransactionScreen />);
    await type("amount-input", "12000");
    await press("transaction-save");
    await waitFor(() =>
      expect(sent).toEqual([["edit", { amount: 12_000_000 }]]),
    );
    await waitFor(() =>
      expect(router.calls).toContainEqual(["back", undefined]),
    );
  });

  test("a confirmed one can be split but keeps its amount", async () => {
    one = tx({ locked: true, category_id: "rent" });
    router.params = { id: "t1", split: "1" };
    await show(<EditTransactionScreen />);
    expect(await screen.findByTestId("split-lines")).toBeTruthy();
    expect(screen.queryByTestId("amount-input")).toBeNull();
    expect(screen.queryByTestId("transaction-date")).toBeNull();
    await type("split-amount-0", "4000");
    await press("split-category-1");
    await press("category-eating-out");
    await press("split-rest-1");
    await press("transaction-save");
    await waitFor(() =>
      expect(sent).toEqual([
        [
          "edit",
          {
            splits: [
              { category_id: "rent", amount: 4_000_000 },
              { category_id: "eating-out", amount: 6_000_000 },
            ],
          },
        ],
      ]),
    );
  });
});

describe("All transactions", () => {
  test("filters, and names each one's account", async () => {
    await show(<AllTransactionsScreen />);
    expect(await screen.findByText("To review · OPay")).toBeTruthy();
    await press("show-review");
    await waitFor(() => expect(asked.at(-1)?.get("to_review")).toBe("true"));
    await press("tx-t1");
    expect(router.calls).toEqual([
      ["push", { pathname: "/transaction/[id]", params: { id: "t1" } }],
    ]);
  });

  test("a category's month asks for its days only", async () => {
    router.params = { category: "rent", month: "2026-06" };
    await show(<AllTransactionsScreen />);
    expect(await screen.findByText("June 2026")).toBeTruthy();
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    expect(asked[0]!.get("category_id")).toBe("rent");
    expect(asked[0]!.get("start_date")).toBe("2026-06-01");
    expect(asked[0]!.get("end_date")).toBe("2026-06-30");
    expect(screen.queryByTestId("show-review")).toBeNull();
  });
});
