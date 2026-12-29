// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Transactions: adding money out, in and between accounts, splitting,
 * editing only what changed, one transaction's detail, and the full list.
 */
import type {
  Account,
  ReceiptDraft,
  ReceiptRead,
  Streak,
  Transaction,
  TransactionDetail,
} from "@monimata/shared-types";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { File } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";
import { http, HttpResponse } from "msw";
import { useState, type ReactElement } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { forgetEarned } from "@/features/streak/earned";
import { useExplained } from "@/features/streak/explained";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { messageText } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";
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
import { streak } from "@/test/streak";
import { Button, ThemeProvider } from "@/ui";

import {
  useAddTransactionAction,
  AddTransactionButton,
  TransactionSnackbar,
} from "../components/AddTransactionButton";
import { SignOutSheet, useSignOut } from "../components/SignOutSheet";
import { hush, undoAdding, useTransactionNotice } from "../notice";
import { refreshTransactions } from "../api/transactions";
import { useReport } from "../report";
import { sendWaiting, useWaiting } from "../waiting";
import { AddTransactionScreen } from "../screens/AddTransactionScreen";
import { CategoryTransactionsScreen } from "../screens/CategoryTransactionsScreen";
import { TransactionsScreen } from "../screens/TransactionsScreen";
import { EditTransactionScreen } from "../screens/EditTransactionScreen";
import { TransactionDetailScreen } from "../screens/TransactionDetailScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

jest.mock("expo-file-system", () => ({
  File: class {
    static pickFileAsync = jest.fn();
    name = "receipt.jpg";
  },
}));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: "compatible" },
}));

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
let toReview: number;
/** The merchant's others in Review, when a category changes. */
let others: number;
/** What the last delete said about the repeat. */
let stopped: string | null;

const plan = "/plans/{plan_id}/transactions" as const;

beforeEach(async () => {
  resetRouter();
  queryClient.clear();
  useTransactionNotice.setState({ notice: null });
  useWaiting.setState({ items: [], sending: null, held: null });
  useReport.setState({ report: null });
  forgetEarned();
  accounts = [
    account("opay", "OPay"),
    account("gt", "GTBank", { institution: "GTBank", bank_slug: "gtbank" }),
  ];
  one = tx();
  matches = [];
  sent = [];
  asked = [];
  toReview = 0;
  others = 0;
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
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budget(query.get("month") ?? "2026-12")),
    ),
    api.get("/plans/{plan_id}/review/count", ({ response }) =>
      response(200).json({ count: toReview }),
    ),
    api.post(
      "/plans/{plan_id}/review/confirm",
      async ({ request, response }) => {
        sent.push(["confirm", await request.json()]);
        one = { ...one, predicted: false, to_review: false };
        return response(200).json({
          undo_id: "u1",
          changed: 1,
          category: null,
        });
      },
    ),
    api.post(
      "/plans/{plan_id}/review/others",
      async ({ request, response }) => {
        sent.push(["others", await request.json()]);
        return response(200).json({
          undo_id: "u2",
          changed: others,
          category: { id: "rent", name: "Rent", emoji: null },
        });
      },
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
      return response(200).json({ ...one, others_to_review: others });
    }),
    api.put(`${plan}/{tx_id}/repeat`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["repeat", body]);
      one = {
        ...one,
        repeat: {
          frequency: body.frequency,
          ends_on: body.ends_on ?? null,
          next_due: "2027-01-23",
          only_one: true,
        },
      };
      return response(200).json(one);
    }),
    api.delete(`${plan}/{tx_id}/repeat`, ({ response }) => {
      sent.push(["stop repeat", null]);
      one = { ...one, repeat: null };
      return response(200).json(one);
    }),
    api.delete(`${plan}/{tx_id}`, ({ params, query, response }) => {
      sent.push(["delete", params.tx_id]);
      stopped = query.get("stop_repeat");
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
/** What the snackbar says, with amounts showing or hidden. */
const said = (hidden = false) => messageText(notice()?.message ?? "", hidden);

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
      expect(said()).toMatch(/^₦2,500\.00 spent\. Rent has ₦.* left\.$/),
    );
    expect(said(true)).toBe("Money spent. It's in Rent.");
  });

  test("money in goes to Ready to Assign; the last account is remembered", async () => {
    await show(<AddTransactionScreen />);
    await type("amount-input", "100");
    expect(await screen.findByText("OPay")).toBeTruthy();
    await fireEvent.press(screen.getByText("In"));
    expect(screen.getByText("Ready to Assign")).toBeTruthy();
    await press("transaction-save");
    await waitFor(() =>
      expect(said()).toBe("₦100.00 received. It's in Ready to Assign."),
    );
    expect(said(true)).toBe("Money received. It's in Ready to Assign.");
    expect(sent[0]![1]).toMatchObject({ type: "credit", category_id: null });
  });

  test("is dated the day and time picked, never later than now", async () => {
    // Only the clock: everything else has to keep running.
    jest.useFakeTimers({
      now: new Date(2026, 5, 12, 16, 30),
      doNotFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "setImmediate",
        "clearImmediate",
        "nextTick",
        "queueMicrotask",
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    });
    try {
      router.params = { account: "opay" };
      await show(<AddTransactionScreen />);
      await type("amount-input", "100");
      expect(await screen.findByText("OPay")).toBeTruthy();
      expect(screen.getByText("12 Jun 2026")).toBeTruthy();
      const pick = (date: Date) =>
        fireEvent(
          screen.getByTestId("transaction-date-picker"),
          "valueChange",
          {},
          date,
        );
      await press("transaction-date-time");
      await pick(new Date(2026, 5, 12, 18, 0));
      expect(screen.getByText("Later than now")).toBeTruthy();
      expect(screen.getByTestId("transaction-save")).toBeDisabled();
      // The day before, that time has been.
      await press("transaction-date");
      await pick(new Date(2026, 5, 11));
      expect(screen.queryByText("Later than now")).toBeNull();
      await press("transaction-save");
      await waitFor(() => expect(sent).toHaveLength(1));
      expect(sent[0]![1]).toMatchObject({
        date: new Date(2026, 5, 11, 18, 0).toISOString(),
      });
      await waitFor(() => expect(notice()).not.toBeNull());
    } finally {
      jest.useRealTimers();
    }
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
    await waitFor(() => expect(said()).toBe("₦5,000.00 moved to Cash."));
    expect(said(true)).toBe("Money moved to Cash.");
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
    let add: () => void = () => {};
    const Screen = () => {
      const action = useAddTransactionAction({ categoryId: "rent" });
      if ("onPress" in action) add = action.onPress;
      return <TransactionSnackbar />;
    };
    await show(<Screen />);
    await act(async () => add());
    expect(router.calls).toEqual([
      ["push", { pathname: "/add-transaction", params: { category: "rent" } }],
    ]);
    await act(async () =>
      useTransactionNotice.setState({
        notice: {
          key: 99,
          message: "Added",
          action: undoAdding(PLAN_ID, tx({ id: "new" })),
        },
      }),
    );
    await press("transaction-snackbar-action");
    await waitFor(() => expect(sent).toEqual([["delete", "new"]]));
    expect(await screen.findByText("Undone")).toBeTruthy();
    await act(async () => hush(notice()!.key));
  });
});

describe("The Streak", () => {
  const earns = (counted: Streak) =>
    server.use(
      api.patch(`${plan}/{tx_id}`, ({ response }) =>
        response(200).json({ ...one, streak: counted, others_to_review: 0 }),
      ),
    );
  beforeEach(() => {
    router.params = { id: "t1" };
  });
  const changeMemo = async () => {
    await type("transaction-memo", "With Ada");
    await fireEvent(screen.getByTestId("transaction-memo"), "blur");
  };

  test("a change that makes today count shows it for a moment", async () => {
    useExplained.setState({ explained: true });
    earns(streak(12));
    await show(<TransactionDetailScreen />);
    await changeMemo();
    const moment = await screen.findByTestId("streak-moment");
    expect(moment.props.accessibilityLabel).toBe("12-day streak");
    fireEvent.press(moment);
    expect(await screen.findByText("Best streak")).toBeTruthy();
    expect(screen.queryByTestId("streak-moment")).toBeNull();
  });

  test("the first time ever, the sheet explains it", async () => {
    useExplained.setState({ explained: false });
    earns(streak(1, {}, [null, null, null, null, "reviewed"]));
    await show(<TransactionDetailScreen />);
    await changeMemo();
    expect(
      await screen.findByText("Your streak starts today", undefined, {
        timeout: 3000,
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId("streak-moment")).toBeNull();
    expect(useExplained.getState().explained).toBe(true);
  });

  test("adding leaves it for the screen behind, which shows it once", async () => {
    useExplained.setState({ explained: true });
    server.use(
      api.post(`${plan}/manual`, ({ response }) =>
        response(201).json(tx({ id: "new", streak: streak(12) })),
      ),
    );
    await show(<AddTransactionScreen />);
    await type("amount-input", "2500");
    await press("transaction-account");
    await press("pick-account-opay");
    await press("transaction-save");
    await waitFor(() => expect(notice()).not.toBeNull());
    expect(screen.queryByTestId("streak-moment")).toBeNull();
    await screen.unmount();

    await show(<TransactionSnackbar />);
    expect(await screen.findByTestId("streak-moment")).toBeTruthy();
    await screen.unmount();
    await show(<TransactionSnackbar />);
    expect(screen.queryByTestId("streak-moment")).toBeNull();
  });
});

describe("Filling it in from a receipt", () => {
  const draft: ReceiptDraft = {
    account_id: "gt",
    to_account_id: null,
    type: "credit",
    amount: 7_500_000,
    date: new Date(2026, 4, 13, 20, 3).toISOString(),
    narration: "Mama Put Kitchen",
    reference: "R1",
  };
  /** What reading each receipt answers, and the form it came in. */
  function receiptSays(answer: ReceiptRead | string) {
    const forms: string[] = [];
    server.use(
      http.post("*/plans/:plan/uploads/receipt", async ({ request }) => {
        forms.push(await request.text());
        return typeof answer === "string"
          ? HttpResponse.json({ detail: answer }, { status: 422 })
          : HttpResponse.json(answer);
      }),
    );
    return forms;
  }
  const choose = async (kind: "photo" | "pdf") => {
    await press("transaction-receipt");
    await press(`receipt-${kind}`);
  };

  beforeEach(() => {
    jest
      .mocked(launchImageLibraryAsync)
      .mockResolvedValue({ assets: [{ uri: "file://r.jpg" }] } as never);
    jest
      .mocked(File.pickFileAsync)
      .mockResolvedValue({ canceled: true } as never);
  });

  test("a screenshot fills in the form, which the user checks and saves", async () => {
    const forms = receiptSays({ transaction_id: null, draft });
    await show(<AddTransactionScreen />);
    await type("transaction-memo", "Lunch with Ada");
    await choose("photo");
    expect(await screen.findByText("Filled in from your receipt")).toBeTruthy();
    expect(screen.queryByTestId("receipt-sheet")).toBeNull();
    expect(forms[0]).not.toContain("transaction_id");
    expect(screen.getByTestId("amount-input")).toHaveProp("value", "7,500");
    expect(screen.getByTestId("transaction-memo")).toHaveProp(
      "value",
      "Lunch with Ada",
    );
    await press("transaction-save");
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual([
      "add",
      expect.objectContaining({
        account_id: "gt",
        type: "credit",
        amount: 7_500_000,
        date: draft.date,
        narration: "Mama Put Kitchen",
        memo: "Lunch with Ada",
        from_receipt: true,
        reference: "R1",
      }),
    ]);
  });

  test("between the user's own accounts, it's a transfer", async () => {
    receiptSays({
      transaction_id: null,
      draft: { ...draft, type: "debit", to_account_id: "opay" },
    });
    await show(<AddTransactionScreen />);
    await choose("photo");
    await screen.findByText("Filled in from your receipt");
    await press("transaction-save");
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual([
      "transfer",
      expect.objectContaining({ from_account_id: "gt", to_account_id: "opay" }),
    ]);
  });

  test("one already in the plan opens", async () => {
    receiptSays({ transaction_id: "t1", draft: null });
    // The app icon's "Upload receipt" opens the choice at once.
    router.params = { receipt: "1" };
    await show(<AddTransactionScreen />);
    await press("receipt-photo");
    await waitFor(() => expect(said()).toBe("You already have this one."));
    expect(router.calls).toEqual([
      ["replace", { pathname: "/transaction/[id]", params: { id: "t1" } }],
    ]);
  });

  test("one that can't be used says why, and the form stays", async () => {
    receiptSays("MoniMata couldn't read this receipt. Fill it in by hand.");
    await show(<AddTransactionScreen />);
    // Backing out of the phone's picker leaves the choice there.
    await choose("pdf");
    expect(screen.getByTestId("receipt-sheet")).toBeTruthy();
    await press("receipt-photo");
    expect(await screen.findByText(/couldn't read this receipt/)).toBeTruthy();
    expect(screen.getByTestId("amount-input")).toHaveProp("value", "");
  });

  test("corrects one that's there already", async () => {
    one = tx({ source: "bank_alert", account_id: "gt", type: "credit" });
    router.params = { id: "t1" };
    const forms = receiptSays({ transaction_id: null, draft });
    await show(<EditTransactionScreen />);
    await choose("photo");
    await screen.findByText("Filled in from your receipt");
    expect(forms[0]).toContain("t1");
    await press("transaction-save");
    // Its description stays as the bank wrote it.
    await waitFor(() =>
      expect(sent).toEqual([["edit", { amount: 7_500_000, date: draft.date }]]),
    );
  });

  test("isn't offered where the bank has settled it", async () => {
    one = tx({ locked: true });
    router.params = { id: "t1" };
    await show(<EditTransactionScreen />);
    await screen.findByTestId("transaction-memo");
    expect(screen.queryByTestId("transaction-receipt")).toBeNull();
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

  test("a push's Change button opens it on its categories", async () => {
    router.params = { id: "t1", choose: "1" };
    await show(<TransactionDetailScreen />);
    await press("category-rent");
    await waitFor(() =>
      expect(sent).toEqual([["edit", { category_id: "rent" }]]),
    );
    // Once: it stays closed after a choice.
    await waitFor(() =>
      expect(screen.queryByTestId("category-rent")).toBeNull(),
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

describe("What Review asks, on one transaction", () => {
  beforeEach(() => {
    router.params = { id: "t1" };
  });

  test("a prediction is confirmed there", async () => {
    one = tx({ category_id: "rent", predicted: true, to_review: true });
    await show(<TransactionDetailScreen />);
    await press("transaction-confirm");
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["t1"] }]]),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("transaction-asked")).toBeNull(),
    );
    expect(notice()?.message).toBe("Lunch confirmed");
  });

  test("a possible duplicate opens Review at that one", async () => {
    one = tx({
      category_id: "rent",
      possible_duplicate_of: "t0",
      to_review: true,
    });
    await show(<TransactionDetailScreen />);
    expect(
      await screen.findByText("This may be in your plan twice."),
    ).toBeTruthy();
    await press("transaction-review");
    expect(router.calls).toEqual([
      ["push", { pathname: "/review", params: { first: "t1" } }],
    ]);
  });

  test("spending with no category only has its field", async () => {
    one = tx({ to_review: true });
    await show(<TransactionDetailScreen />);
    await screen.findByTestId("transaction-category");
    expect(screen.queryByTestId("transaction-asked")).toBeNull();
  });

  test("filing one offers the merchant's others", async () => {
    one = tx({ to_review: true });
    others = 3;
    await show(<TransactionDetailScreen />);
    await press("transaction-category");
    await press("category-rent");
    await waitFor(() =>
      expect(notice()?.message).toBe("3 more from Lunch to review"),
    );
    await act(async () => notice()?.action?.run());
    await waitFor(() =>
      expect(sent.at(-1)).toEqual(["others", { transaction_id: "t1" }]),
    );
    await waitFor(() => expect(notice()?.message).toBe("3 filed under Rent"));
    expect(notice()?.action?.label).toBe("Undo");
  });

  test("one from before its account started offers the others there", async () => {
    one = tx({ counts: false });
    others = 2;
    await show(<TransactionDetailScreen />);
    await press("transaction-category");
    await press("category-rent");
    await waitFor(() =>
      expect(notice()?.message).toBe("2 more from Lunch in your history"),
    );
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

describe("Repeats", () => {
  test("is chosen while adding", async () => {
    router.params = { account: "opay" };
    await show(<AddTransactionScreen />);
    await type("amount-input", "5000");
    await press("transaction-repeat");
    await press("repeat-monthly");
    expect(await screen.findByText(/The next one is added on/)).toBeTruthy();
    await press("repeat-save");
    expect(await screen.findByText("Every month")).toBeTruthy();
    await press("transaction-save");
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]![1]).toMatchObject({
      id: expect.stringMatching(/./),
      repeat: { frequency: "monthly", ends_on: null },
    });
    await waitFor(() => expect(notice()).not.toBeNull());
  });

  test("starts and stops from the detail", async () => {
    router.params = { id: "t1" };
    await show(<TransactionDetailScreen />);
    await press("transaction-repeat");
    await press("repeat-weekly");
    await press("repeat-save");
    await waitFor(() =>
      expect(sent).toEqual([
        ["repeat", { frequency: "weekly", ends_on: null }],
      ]),
    );
    expect(await screen.findByText(/^Next on 23 January/)).toBeTruthy();
    await press("transaction-repeat");
    await press("repeat-never");
    await press("repeat-save");
    await waitFor(() => expect(sent.at(-1)).toEqual(["stop repeat", null]));
  });

  test("deleting one asks whether to stop the rest", async () => {
    router.params = { id: "t1" };
    one = tx({
      repeat: {
        frequency: "monthly",
        next_due: "2027-01-23",
        ends_on: null,
        only_one: false,
      },
    });
    await show(<TransactionDetailScreen />);
    await fireEvent.press(
      await screen.findByRole("menuitem", { name: "Delete" }),
    );
    await press("delete-transaction-stop");
    await waitFor(() => expect(sent).toEqual([["delete", "t1"]]));
    expect(stopped).toBe("true");
  });
});

describe("Without a connection", () => {
  beforeEach(async () => {
    router.params = { account: "opay" };
    // What the phone already has: the accounts, and the Plan's categories.
    await show(<TransactionsScreen />);
    await screen.findByText("To review · OPay");
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await screen.unmount();
    onlineManager.setOnline(false);
  });
  afterEach(() => onlineManager.setOnline(true));

  const items = () => useWaiting.getState().items;
  async function addOne() {
    await show(<AddTransactionScreen />);
    await type("amount-input", "2500");
    await type("transaction-description", "Fuel");
    await press("transaction-save");
    await waitFor(() => expect(items()).toHaveLength(1));
    await screen.unmount();
  }

  test("adding waits, and is sent once online", async () => {
    await addOne();
    expect(sent).toEqual([]);
    expect(notice()?.message).toMatch(/^Waiting to send/);
    const { id } = items()[0]!;

    await show(<TransactionsScreen />);
    expect(await screen.findByText("Waiting to send")).toBeTruthy();
    await press(`waiting-${id}`);
    expect(router.calls.at(-1)).toEqual([
      "push",
      { pathname: "/add-transaction", params: { waiting: id } },
    ]);

    onlineManager.setOnline(true);
    await act(() => sendWaiting(queryClient));
    expect(sent).toEqual([
      ["add", expect.objectContaining({ id, amount: 2_500_000 })],
    ]);
    expect(items()).toEqual([]);
    expect(screen.queryByText("Waiting to send")).toBeNull();
    expect(notice()?.message).toBe("Your waiting transaction was sent.");
  });

  test("one the API refuses stays, with why, until it's changed", async () => {
    await addOne();
    server.use(
      api.post(`${plan}/manual`, ({ response }) =>
        response.untyped(
          HttpResponse.json(
            { detail: "That account is closed. Reopen it first." },
            { status: 422 },
          ),
        ),
      ),
    );
    onlineManager.setOnline(true);
    await act(() => sendWaiting(queryClient));
    expect(items()[0]).toMatchObject({
      problem: "That account is closed. Reopen it first.",
    });
    await show(<TransactionsScreen />);
    expect(
      await screen.findByText(/^Couldn't send\. That account is closed/),
    ).toBeTruthy();
    await screen.unmount();

    const { id } = items()[0]!;
    router.params = { waiting: id };
    await show(<AddTransactionScreen />);
    expect(await screen.findByTestId("amount-input")).toHaveProp(
      "value",
      "2,500",
    );
    // Nothing goes while it's open.
    expect(useWaiting.getState().held).toBe(id);
    await type("amount-input", "3000");
    await press("transaction-save");
    // The first copy may have arrived, so this one takes its place.
    expect(items()[0]).toMatchObject({
      problem: null,
      replaces: [id],
      entry: { amount: 3_000_000, description: "Fuel" },
    });
    expect(items()[0]!.id).not.toBe(id);
  });

  test("a server that can't answer leaves it waiting", async () => {
    await addOne();
    server.use(
      api.post(`${plan}/manual`, ({ response }) =>
        response.untyped(HttpResponse.json({}, { status: 503 })),
      ),
    );
    onlineManager.setOnline(true);
    await act(() => sendWaiting(queryClient));
    expect(items()).toHaveLength(1);
    expect(items()[0]!.problem).toBeNull();
  });

  test("a waiting one can be deleted, and that undone", async () => {
    await addOne();
    router.params = { waiting: items()[0]!.id };
    await show(<AddTransactionScreen />);
    await press("waiting-delete");
    expect(items()).toEqual([]);
    await act(async () => notice()!.action!.run());
    expect(items()).toHaveLength(1);
  });

  test("signing out says what would be lost", async () => {
    await addOne();
    function Leave() {
      const [asking, setAsking] = useState(false);
      const leave = useSignOut(() => setAsking(true));
      return (
        <>
          <Button label="Leave" onPress={leave} testID="leave" />
          <SignOutSheet
            isPresented={asking}
            onDismiss={() => setAsking(false)}
          />
        </>
      );
    }
    await show(<Leave />);
    await press("leave");
    expect(await screen.findByText("Lose a transaction?")).toBeTruthy();
    expect(useSession.getState().status).toBe("signedIn");
    await press("sign-out-confirm");
    await waitFor(() => expect(useSession.getState().status).toBe("signedOut"));
    expect(items()).toEqual([]);
  });
});

describe("Reporting a misread alert", () => {
  test("offers it after a correction, and sends only what it shows", async () => {
    let report: unknown;
    server.use(
      http.post(`${AUTH_URL}/alert-reports`, async ({ request }) => {
        report = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    one = tx({ source: "bank_alert" });
    router.params = { id: "t1" };
    await show(<EditTransactionScreen />);
    await type("amount-input", "12000");
    await fireEvent.press(screen.getByText("In"));
    await press("transaction-save");
    await waitFor(() => expect(notice()?.action?.label).toBe("Report"));
    await screen.unmount();

    await show(<AddTransactionButton />);
    await press("transaction-snackbar-action");
    expect(await screen.findByText("Amount and direction")).toBeTruthy();
    expect(report).toBeUndefined();
    await press("report-send");
    await waitFor(() =>
      expect(report).toEqual({
        bank: "opay",
        details: ["amount", "direction"],
        app_version: expect.any(String),
      }),
    );
    await waitFor(() =>
      expect(notice()?.message).toBe("Report sent. Thank you."),
    );
  });

  test("a new category or memo is no misreading", async () => {
    one = tx({ source: "bank_alert", category_id: "rent" });
    router.params = { id: "t1" };
    await show(<EditTransactionScreen />);
    await type("transaction-memo", "Lunch with Tolu");
    await press("transaction-save");
    await waitFor(() =>
      expect(router.calls).toContainEqual(["back", undefined]),
    );
    expect(notice()).toBeNull();
  });
});

describe("The Transactions tab, and a category's", () => {
  test("filters, and names each one's account", async () => {
    await show(<TransactionsScreen />);
    expect(await screen.findByText("To review · OPay")).toBeTruthy();
    await press("show-in");
    await waitFor(() => expect(asked.at(-1)?.get("type")).toBe("credit"));
    await press("tx-t1");
    expect(router.calls).toEqual([
      ["push", { pathname: "/transaction/[id]", params: { id: "t1" } }],
    ]);
  });

  test("a link to the tab starts it afresh; coming back doesn't", async () => {
    const tab = () => (
      <GestureHandlerRootView>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <TransactionsScreen />
          </ThemeProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    );
    const typed = () => screen.getByTestId("transactions-search").props.value;
    const { rerender } = await render(tab());
    await type("transactions-search", "kfc");
    await rerender(tab());
    expect(typed()).toBe("kfc");
    router.params = { at: "1" };
    await rerender(tab());
    expect(typed()).toBe("");
  });

  test("a category's month asks for its days only", async () => {
    router.params = { id: "rent", month: "2026-06" };
    await show(<CategoryTransactionsScreen />);
    expect(await screen.findByText("June 2026")).toBeTruthy();
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    expect(asked[0]!.get("category_id")).toBe("rent");
    expect(asked[0]!.get("start_date")).toBe("2026-06-01");
    expect(asked[0]!.get("end_date")).toBe("2026-06-30");
    expect(screen.queryByTestId("show-in")).toBeNull();
  });

  test("the way into Review shows while something waits there", async () => {
    await show(<TransactionsScreen />);
    await screen.findByText("To review · OPay");
    expect(screen.queryByTestId("review-prompt")).toBeNull();
    toReview = 12;
    await act(() => refreshTransactions(queryClient));
    expect(await screen.findByText("12 to review")).toBeTruthy();
    await press("review-prompt");
    expect(router.calls).toEqual([["push", "/review"]]);
  });

  test("a prediction reads as a question, and is said as one", async () => {
    one = tx({ category_id: "rent", predicted: true, to_review: true });
    await show(<TransactionsScreen />);
    expect(await screen.findByText("Rent? · OPay")).toBeTruthy();
    expect(
      screen.getByLabelText(/probably Rent, to review · OPay/),
    ).toBeTruthy();
  });
});
