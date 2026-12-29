// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Review: settling a Merchant's transactions together, the deck of cards by
 * button and by swipe, undoing, answers that don't go through, and the end.
 */
import type {
  Account,
  Review,
  ReviewCard,
  ReviewGroup,
  Streak,
  Transaction,
} from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { createGestureController } from "react-native-gesture-handler/jest-utils";

import { useExplained } from "@/features/streak/explained";
import { useTransactionNotice } from "@/features/transactions/notice";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { setAmountsHidden } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";
import { amountsOnScreen } from "@/test/amounts";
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
import { streak } from "@/test/streak";
import { ThemeProvider } from "@/ui";

import { ReviewScreen, SortHistoryScreen } from "../screens/ReviewScreen";
import { useSwipeHint } from "../swipeHint";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

const food = { id: "eating-out", name: "Eating out", emoji: "🍔" };
const bills = { id: "internet", name: "Internet & Data", emoji: "🌐" };

function tx(id: string, name: string, more: Partial<Transaction> = {}) {
  return {
    id,
    account_id: "opay",
    date: new Date(2026, 11, 20, 9, 15).toISOString(),
    amount: -5_000_000,
    narration: `POS ${name}`,
    display_name: name,
    type: "debit",
    category_id: null,
    memo: null,
    is_split: false,
    source: "bank_alert",
    transfer_id: null,
    counts: true,
    to_review: true,
    ...more,
  } as Transaction;
}

function group(
  name: string,
  ids: string[],
  more: Partial<ReviewGroup> = {},
): ReviewGroup {
  return {
    name,
    category: null,
    suggestions: [],
    add: null,
    total: ids.length * 5_000_000,
    transactions: ids.map((id) => tx(id, name)),
    ...more,
  };
}

function card(
  id: string,
  name: string,
  more: Partial<ReviewCard> = {},
): ReviewCard {
  return {
    ask: "category",
    transaction: tx(id, name),
    category: food,
    suggestions: [],
    add: null,
    halves: [],
    to_account_id: null,
    duplicate_of: null,
    ...more,
  };
}

let review: Review;
/** History to sort, which nothing in Review may change. */
let past: Review;
/** Every answer sent, as [route, body]. */
let sent: [string, unknown][];
let undone: string[];
/** What waited before each answer, which undoing it brings back. */
let earlier: Record<string, Review>;
let fails: boolean;
/** The status that undoing fails with. */
let undoFails: number | null;
/** Holds answers back, as on a slow connection. */
let slow: Promise<void> | null;
/** The Streak before the first answer, and what that makes it. */
let before: Streak;
let after: Streak | null;

const path = "/plans/{plan_id}/review" as const;

/** The API no longer lists what was answered. */
function settle(ids: readonly string[]): void {
  const open = (t: Transaction) => !ids.includes(t.id);
  const groups = review.groups
    .map((g) => ({ ...g, transactions: g.transactions.filter(open) }))
    .filter((g) => g.transactions.length > 0);
  const cards = review.cards.filter((c) => open(c.transaction));
  review = {
    ...review,
    groups,
    cards,
    count: cards.length + groups.flatMap((g) => g.transactions).length,
  };
}

beforeEach(async () => {
  resetRouter();
  queryClient.clear();
  useTransactionNotice.setState({ notice: null });
  setAmountsHidden(false);
  useSwipeHint.setState({ shown: false, swiped: false });
  review = { count: 0, held: 0, groups: [], cards: [] };
  past = review;
  sent = [];
  undone = [];
  earlier = {};
  fails = false;
  undoFails = null;
  slow = null;
  before = streak(11, { reviewed_today: false }, ["reviewed", "reviewed"]);
  after = null;
  useExplained.setState({ explained: true });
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
  const done = (ids: string[], category: typeof food | null = food) => {
    earlier[`undo-${sent.length}`] = review;
    settle(ids);
    const counted = after;
    if (after) before = after;
    after = null;
    return {
      undo_id: `undo-${sent.length}`,
      changed: ids.length,
      category,
      streak: counted,
    };
  };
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
      response(200).json([
        { id: "opay", name: "OPay", closed_at: null },
        { id: "gt", name: "GTBank", closed_at: null },
      ] as Account[]),
    ),
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budget(query.get("month") ?? "2026-12")),
    ),
    api.get(path, ({ response }) => response(200).json(review)),
    api.get(`${path}/history`, ({ response }) => response(200).json(past)),
    api.get(`${path}/history/count`, ({ response }) =>
      response(200).json({ count: past.count }),
    ),
    api.get("/streak", ({ response }) => response(200).json(before)),
    api.get(`${path}/count`, ({ response }) =>
      response(200).json({ count: review.count }),
    ),
    api.post(`${path}/confirm`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["confirm", body]);
      await slow;
      if (fails) return response.untyped(new Response(null, { status: 500 }));
      return response(200).json(done(body.transaction_ids));
    }),
    api.post(`${path}/categorise`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["categorise", body]);
      return response(200).json(
        done(body.transaction_ids, body.category_id === null ? null : food),
      );
    }),
    api.post(`${path}/not-transfer`, async ({ request, response }) => {
      const body = await request.json();
      sent.push(["not-transfer", body]);
      return response(200).json(done([body.transaction_id], null));
    }),
    api.post(`${path}/undo/{undo_id}`, ({ params, response }) => {
      if (undoFails) {
        return response.untyped(new Response(null, { status: undoFails }));
      }
      undone.push(params.undo_id);
      review = earlier[params.undo_id]!;
      return response(204).empty();
    }),
  );
});

afterEach(() => settleQueries(queryClient));

const ui = (screen = <ReviewScreen />) => (
  <GestureHandlerRootView>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>{screen}</ThemeProvider>
    </QueryClientProvider>
  </GestureHandlerRootView>
);
const show = () => render(ui());
const press = async (id: string) =>
  fireEvent.press(await screen.findByTestId(id));
const notice = () => useTransactionNotice.getState().notice;
const swipe = (x: number, velocityX = 0) =>
  act(async () => {
    const finger = createGestureController<{
      translationX: number;
      velocityX: number;
    }>("review-swipe");
    finger.begin();
    finger.activate();
    finger.update({ translationX: x, velocityX });
    finger.end({ translationX: x, velocityX });
  });

describe("A merchant's transactions together", () => {
  beforeEach(() => {
    review = {
      count: 6,
      held: 0,
      groups: [
        group("Chicken Republic", ["a", "b"], { category: food }),
        group("MTN", ["c", "d"], { category: bills }),
      ],
      cards: [card("e", "Uber"), card("f", "Shoprite")],
    };
  });

  test("one tap confirms them, and it can be undone", async () => {
    await show();
    expect(await screen.findByText("Eating out?")).toBeTruthy();
    await press("review-group-Chicken Republic-yes");
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["a", "b"] }]]),
    );
    expect(screen.queryByTestId("review-group-Chicken Republic")).toBeNull();
    await press("review-undo");
    expect(screen.getByTestId("review-group-Chicken Republic")).toBeTruthy();
    await waitFor(() => expect(undone).toEqual(["undo-1"]));
    expect(screen.queryByTestId("review-undo")).toBeNull();
    // The one leaving and the one coming back say it all.
    expect(notice()).toBeNull();
  });

  test("undoing brings back the list from the cards", async () => {
    await show();
    fireEvent.press(await screen.findByText("Confirm all 4"));
    expect(await screen.findByText("2 to go")).toBeTruthy();
    await press("review-undo");
    expect(await screen.findByText("Confirm all 4")).toBeTruthy();
    // In the order they were in.
    const names = screen.getAllByText(/^(Chicken Republic|MTN)$/);
    expect(names.map((n) => n.props.children)).toEqual([
      "Chicken Republic",
      "MTN",
    ]);
  });

  test("Confirm all settles every prediction, then the cards come", async () => {
    await show();
    fireEvent.press(await screen.findByText("Confirm all 4"));
    await waitFor(() =>
      expect(sent).toEqual([
        ["confirm", { transaction_ids: ["a", "b", "c", "d"] }],
      ]),
    );
    expect(await screen.findByText("2 to go")).toBeTruthy();
    expect(screen.getByTestId("review-card-e")).toBeTruthy();
  });

  test("a group's transactions hide their amounts, seen and spoken", async () => {
    setAmountsHidden(true);
    await show();
    await press("review-group-MTN-open");
    expect(await screen.findByTestId("group-tx-d")).toHaveTextContent(
      /^₦••••••/,
    );
    expect(screen.getByTestId("group-tx-d").props.accessibilityLabel).toMatch(
      /^amount hidden, /,
    );
    expect(amountsOnScreen()).toEqual([]);
  });

  test("one can be left out of its group", async () => {
    await show();
    await press("review-group-MTN-open");
    await press("group-tx-d");
    await press("group-yes");
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["c"] }]]),
    );
  });

  test("a wrong prediction is changed for the whole group", async () => {
    await show();
    await press("review-group-MTN-open");
    await press("group-choose");
    await press("category-rent");
    await waitFor(() =>
      expect(sent).toEqual([
        ["categorise", { transaction_ids: ["c", "d"], category_id: "rent" }],
      ]),
    );
  });

  test("a category that isn't there is made and chosen in one go", async () => {
    const made: unknown[] = [];
    server.use(
      api.post("/plans/{plan_id}/categories", async ({ request, response }) => {
        made.push(await request.json());
        return response(201).json({ id: "chop" } as never);
      }),
    );
    await show();
    await press("review-group-MTN-open");
    await press("group-choose");
    await fireEvent.changeText(
      await screen.findByPlaceholderText("Search categories"),
      "Chop money ",
    );
    expect(screen.getByText("No category called “Chop money”")).toBeTruthy();
    await press("category-new");
    // It starts with what was searched for.
    expect(screen.getByDisplayValue("Chop money")).toBeTruthy();
    await press("new-category-continue");
    await press("new-category-save");
    await waitFor(() =>
      expect(sent).toEqual([
        ["categorise", { transaction_ids: ["c", "d"], category_id: "chop" }],
      ]),
    );
    expect(made).toEqual([
      { group_id: expect.any(String), name: "Chop money", emoji: null },
    ]);
  });

  test("making one can be given up for the list", async () => {
    await show();
    await press("review-group-MTN-open");
    await press("group-choose");
    await press("category-new");
    expect(screen.getByTestId("new-category-name").props.value).toBe("");
    await press("new-category-back");
    expect(await screen.findByTestId("category-rent")).toBeTruthy();
    expect(sent).toEqual([]);
  });

  test("a name that's there already isn't offered again", async () => {
    await show();
    await press("review-group-MTN-open");
    await press("group-choose");
    await fireEvent.changeText(
      await screen.findByPlaceholderText("Search categories"),
      "rent",
    );
    expect(await screen.findByTestId("category-rent")).toBeTruthy();
    expect(screen.queryByTestId("category-new")).toBeNull();
  });

  test("the cards can be done first", async () => {
    await show();
    fireEvent.press(await screen.findByText("Go to the other 2"));
    expect(await screen.findByText("2 to go")).toBeTruthy();
  });
});

describe("The deck", () => {
  test("yes confirms the top card, and the next one comes", async () => {
    review = {
      ...review,
      count: 2,
      cards: [card("e", "Uber"), card("f", "Shoprite")],
    };
    await show();
    expect(await screen.findByText("2 to go")).toBeTruthy();
    await press("review-yes");
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["e"] }]]),
    );
    expect(await screen.findByText("Last one")).toBeTruthy();
    await press("review-yes");
    expect(await screen.findByText("All caught up")).toBeTruthy();
    expect(notice()).toBeNull();
    await press("review-done");
    expect(router.calls).toEqual([["back", undefined]]);
  });

  test("a swipe right is yes, left is for later, a short one neither", async () => {
    review = {
      ...review,
      count: 2,
      cards: [card("e", "Uber"), card("f", "Shoprite")],
    };
    await show();
    await screen.findByText("2 to go");
    await swipe(20);
    expect(screen.getByText("2 to go")).toBeTruthy();
    await swipe(-500);
    expect(await screen.findByText("Last one")).toBeTruthy();
    expect(sent).toEqual([]);
    await swipe(40, 1500); // a flick
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["f"] }]]),
    );
    expect(await screen.findByText("1 for later")).toBeTruthy();
    await press("review-again");
    expect(await screen.findByTestId("review-card-e")).toBeTruthy();
  });

  test("a screen reader is taken to the next card, then to the end", async () => {
    const focused = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    const enabled = jest.mocked(AccessibilityInfo.isScreenReaderEnabled);
    focused.mockClear();
    enabled.mockResolvedValue(true);
    review = {
      ...review,
      count: 2,
      cards: [card("e", "Uber"), card("f", "Bolt")],
    };
    await show();
    await screen.findByText("2 to go");
    expect(focused).not.toHaveBeenCalled();
    await press("review-later");
    await waitFor(() => expect(focused).toHaveBeenCalledTimes(1));
    await press("review-later");
    await waitFor(() => expect(focused).toHaveBeenCalledTimes(2));
    expect(focused).toHaveBeenLastCalledWith(expect.anything(), "focus");
    enabled.mockResolvedValue(false);
  });

  test("says cards can be swiped, until one has been", async () => {
    review = {
      ...review,
      count: 2,
      cards: [card("e", "Uber"), card("f", "Ade Bello", { category: null })],
    };
    await show();
    // Hidden from screen readers, which have the buttons.
    const hint = (text: string) =>
      screen.queryByText(text, { includeHiddenElements: true });
    await screen.findByText("2 to go");
    expect(hint("Swipe right for yes, left for later")).toBeTruthy();
    expect(useSwipeHint.getState().shown).toBe(true); // leaned each way
    await press("review-later");
    // A button isn't a swipe, and this card has nothing to say yes to.
    expect(await screen.findByText("Last one")).toBeTruthy();
    expect(hint("Swipe left for later")).toBeTruthy();
    await swipe(-500);
    await press("review-again");
    await screen.findByText("2 to go");
    expect(hint("Swipe right for yes, left for later")).toBeNull();
  });

  test("with nothing to say yes to, a card won't go right", async () => {
    review = {
      ...review,
      count: 1,
      cards: [card("e", "Ade Bello", { category: null, suggestions: [food] })],
    };
    await show();
    await screen.findByText("What was this for?");
    await swipe(500, 2000);
    expect(screen.getByText("Last one")).toBeTruthy();
    expect(screen.queryByTestId("review-yes")).toBeNull();
    await press("review-suggestion-eating-out");
    await waitFor(() =>
      expect(sent).toEqual([
        ["categorise", { transaction_ids: ["e"], category_id: "eating-out" }],
      ]),
    );
  });

  test("a card that didn't go through comes back", async () => {
    review = { ...review, count: 1, cards: [card("e", "Uber")] };
    fails = true;
    await show();
    await press("review-yes");
    await waitFor(() => expect(notice()).not.toBeNull());
    expect(await screen.findByTestId("review-card-e")).toBeTruthy();
    expect(screen.getByText("Last one")).toBeTruthy();
  });

  test("not a transfer, then what it was for", async () => {
    review = {
      ...review,
      count: 1,
      cards: [
        card("e", "Ada Obi", {
          ask: "transfer",
          category: null,
          halves: [tx("g", "Ada Obi", { account_id: "gt" })],
        }),
      ],
    };
    await show();
    expect(
      await screen.findByText("Did you move this to GTBank?"),
    ).toBeTruthy();
    await press("review-no");
    await waitFor(() =>
      expect(sent).toEqual([["not-transfer", { transaction_id: "e" }]]),
    );
  });

  test("opened from a transaction, its card comes first", async () => {
    review = {
      count: 4,
      held: 0,
      groups: [group("MTN", ["c", "d"], { category: bills })],
      cards: [card("e", "Uber"), card("f", "Shoprite")],
    };
    router.params = { first: "f" };
    await show();
    await screen.findByText("2 to go");
    await press("review-yes");
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["f"] }]]),
    );
  });

  test("another push while Review is open brings its card up", async () => {
    review = {
      count: 4,
      held: 0,
      groups: [group("MTN", ["c", "d"], { category: bills })],
      cards: [card("e", "Uber"), card("f", "Shoprite")],
    };
    const { rerender } = await show();
    await screen.findByText("MTN");
    // The merchants to settle together come first.
    expect(screen.queryByTestId("review-yes")).toBeNull();
    router.params = { first: "f" };
    await rerender(ui());
    await press("review-yes");
    await waitFor(() =>
      expect(sent).toEqual([["confirm", { transaction_ids: ["f"] }]]),
    );
  });
});

describe("Undo", () => {
  beforeEach(() => {
    review = {
      ...review,
      count: 3,
      cards: [card("e", "Uber"), card("f", "Shoprite"), card("g", "Netflix")],
    };
  });
  /** The card on top, which is the one the buttons answer. */
  const answerTop = async () => {
    const before = sent.length;
    await press("review-yes");
    await waitFor(() => expect(sent).toHaveLength(before + 1));
    return (sent.at(-1)![1] as { transaction_ids: string[] })
      .transaction_ids[0];
  };

  test("there's nothing to undo at first", async () => {
    await show();
    await screen.findByText("3 to go");
    expect(screen.queryByTestId("review-undo")).toBeNull();
  });

  test("takes back one thing at a time, the last first", async () => {
    await show();
    expect(await answerTop()).toBe("e");
    await press("review-later"); // f
    expect(await screen.findByText("Last one")).toBeTruthy();
    // One put off was never sent.
    await press("review-undo");
    expect(screen.getByText("2 to go")).toBeTruthy();
    expect(undone).toEqual([]);
    await press("review-undo");
    expect(screen.getByText("3 to go")).toBeTruthy();
    await waitFor(() => expect(undone).toEqual(["undo-1"]));
    expect(screen.queryByTestId("review-undo")).toBeNull();
    // They come back in front, the last to come back on top.
    expect(await answerTop()).toBe("e");
    expect(await answerTop()).toBe("f");
  });

  test("pressed again before the screen catches up, it takes back the one before", async () => {
    await show();
    await answerTop();
    await answerTop();
    const button = await screen.findByTestId("review-undo");
    await act(async () => {
      for (let i = 0; i < 3; i++) fireEvent.press(button);
    });
    await waitFor(() => expect(undone).toEqual(["undo-2", "undo-1"]));
    expect(screen.getByText("3 to go")).toBeTruthy();
    expect(notice()).toBeNull();
  });

  test("a swipe the wrong way is taken back too", async () => {
    await show();
    await screen.findByText("3 to go");
    await swipe(-500);
    expect(await screen.findByText("2 to go")).toBeTruthy();
    await press("review-undo");
    expect(await answerTop()).toBe("e");
  });

  test("works before the answer is through, and answering again waits", async () => {
    let through = () => {};
    slow = new Promise((resolve) => (through = resolve));
    await show();
    expect(await answerTop()).toBe("e");
    expect(await screen.findByText("2 to go")).toBeTruthy();
    await press("review-undo");
    expect(screen.getByText("3 to go")).toBeTruthy();
    await press("review-later");
    await press("review-undo");
    await press("review-yes"); // e again
    await act(async () => {});
    expect(sent).toHaveLength(1);
    expect(undone).toEqual([]);
    await act(async () => through());
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(undone).toEqual(["undo-1"]);
    expect(sent[1]).toEqual(sent[0]);
    expect(await screen.findByText("2 to go")).toBeTruthy();
  });

  test("one that didn't go through can be tried again", async () => {
    undoFails = 500;
    await show();
    await answerTop();
    expect(await screen.findByText("2 to go")).toBeTruthy();
    await press("review-undo");
    await waitFor(() => expect(notice()).not.toBeNull());
    expect(await screen.findByText("2 to go")).toBeTruthy();
    undoFails = null;
    await press("review-undo");
    await waitFor(() => expect(undone).toEqual(["undo-1"]));
    expect(screen.getByText("3 to go")).toBeTruthy();
  });

  test("one that has changed since can't be", async () => {
    undoFails = 409;
    await show();
    await answerTop();
    await press("review-undo");
    await waitFor(() => expect(notice()).not.toBeNull());
    expect(await screen.findByText("2 to go")).toBeTruthy();
    expect(screen.queryByTestId("review-undo")).toBeNull();
  });

  test("an answer that didn't go through leaves nothing to undo", async () => {
    fails = true;
    await show();
    await answerTop();
    expect(await screen.findByText("3 to go")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("review-undo")).toBeNull());
  });

  test("is still there once it's finished", async () => {
    review = { ...review, count: 1, cards: [card("e", "Uber")] };
    await show();
    await press("review-yes");
    expect(await screen.findByText("All caught up")).toBeTruthy();
    await press("review-undo");
    expect(await screen.findByText("Last one")).toBeTruthy();
    expect(screen.getByTestId("review-card-e")).toBeTruthy();
  });
});

test("nothing to review, but alerts wait for an account", async () => {
  review = { ...review, held: 1 };
  await show();
  expect(await screen.findByText("All caught up")).toBeTruthy();
  await press("review-held");
  expect(router.calls).toEqual([["push", "/bank-alerts"]]);
});

test("with Review done, history is there to sort", async () => {
  past = { ...past, count: 12 };
  review = { ...review, count: 1, cards: [card("e", "Uber")] };
  await show();
  await screen.findByText("Last one");
  expect(screen.queryByTestId("sort-history")).toBeNull();
  await press("review-yes");
  expect(await screen.findByTestId("sort-history")).toHaveTextContent(
    /Sort 12 past transactions/,
  );
  await press("sort-history");
  expect(router.calls).toEqual([["push", "/sort-history"]]);
});

describe("The Streak", () => {
  beforeEach(() => {
    review = {
      ...review,
      count: 2,
      cards: [card("e", "Uber"), card("f", "Shoprite")],
    };
  });

  test("the day's first answer shows it, and the next can go ahead", async () => {
    after = streak(12);
    await show();
    await press("review-yes");
    const moment = await screen.findByTestId("streak-moment");
    expect(moment.props.accessibilityLabel).toBe("12-day streak");
    expect(screen.getByTestId("review-card-f")).toBeTruthy();
    fireEvent.press(moment);
    expect(await screen.findByText("Best streak")).toBeTruthy();
    expect(screen.queryByTestId("streak-moment")).toBeNull();
  });

  test("later answers don't", async () => {
    await show();
    await press("review-yes");
    await waitFor(() => expect(review.count).toBe(1));
    await settleQueries(queryClient);
    expect(screen.queryByTestId("streak-moment")).toBeNull();
  });

  test("the first time ever it explains itself instead", async () => {
    useExplained.setState({ explained: false });
    after = streak(1, {}, [null, null, null, null, "reviewed"]);
    await show();
    await press("review-yes");
    expect(await screen.findByText("Got it")).toBeTruthy();
    expect(screen.queryByTestId("streak-moment")).toBeNull();
    expect(useExplained.getState().explained).toBe(true);
  });

  test("finishing celebrates it", async () => {
    after = streak(12);
    await show();
    await press("review-yes");
    await screen.findByTestId("review-card-f");
    await waitFor(() => expect(sent).toHaveLength(1));
    await press("review-yes");
    expect(await screen.findByTestId("streak-finish")).toBeTruthy();
    expect(screen.queryByTestId("streak-moment")).toBeNull();
    expect(screen.getByText("You're all caught up.")).toBeTruthy();
  });

  test("not when some were left for later", async () => {
    after = streak(12);
    await show();
    await press("review-yes");
    await screen.findByTestId("review-card-f");
    await press("review-later");
    expect(await screen.findByText("1 for later")).toBeTruthy();
    expect(screen.queryByTestId("streak-finish")).toBeNull();
  });
});

test("the last answer has to go through before it's all caught up", async () => {
  review = { ...review, count: 1, cards: [card("e", "Uber")] };
  fails = true;
  await show();
  await press("review-yes");
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(await screen.findByTestId("review-card-e")).toBeTruthy();
  expect(screen.queryByText("All caught up")).toBeNull();
});

describe("Sorting history", () => {
  beforeEach(() => {
    past = {
      count: 3,
      held: 0,
      groups: [group("Landlord", ["h1"]), group("Ada Obi", ["h2", "h3"])],
      cards: [],
    };
    // Today already counts: sorting has no business celebrating it.
    before = streak(12);
    server.use(
      api.post(`${path}/categorise`, async ({ request, response }) => {
        const { transaction_ids: ids } = await request.json();
        sent.push(["categorise", ids]);
        const groups = past.groups
          .map((g) => ({
            ...g,
            transactions: g.transactions.filter((t) => !ids.includes(t.id)),
          }))
          .filter((g) => g.transactions.length > 0);
        past = { ...past, groups };
        return response(200).json({
          undo_id: "undo-1",
          changed: ids.length,
          category: food,
          streak: null,
        });
      }),
    );
  });

  test("each merchant is filed at once, until all of it is", async () => {
    await render(ui(<SortHistoryScreen />));
    expect(await screen.findByText("What was it for?")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Landlord, 1 transaction, / }),
    ).toBeTruthy();
    for (const name of ["Landlord", "Ada Obi"]) {
      await press(`review-group-${name}-yes`);
      await fireEvent.press(await screen.findByText("Eating out"));
    }
    await waitFor(() =>
      expect(sent).toEqual([
        ["categorise", ["h1"]],
        ["categorise", ["h2", "h3"]],
      ]),
    );
    expect(await screen.findByText("All sorted")).toBeTruthy();
    expect(screen.queryByTestId("streak-finish")).toBeNull();
  });

  test("Review's own list stays out of it", async () => {
    review = { ...review, count: 1, cards: [card("e", "Uber")] };
    await render(ui(<SortHistoryScreen />));
    expect(await screen.findByTestId("review-group-Landlord")).toBeTruthy();
    expect(screen.queryByTestId("review-to-cards")).toBeNull();
  });
});
