// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, ReviewCard, Transaction } from "@monimata/shared-types";

import { questionOf, yesFor } from "../questions";

const accounts = [
  { id: "opay", name: "OPay" },
  { id: "gt", name: "GTBank" },
  { id: "cash", name: "Wallet" },
] as Account[];
const tx = (id: string, account_id = "opay") =>
  ({ id, account_id }) as Transaction;
const card = (more: Partial<ReviewCard>): ReviewCard => ({
  ask: "category",
  transaction: tx("t1"),
  category: null,
  suggestions: [],
  add: null,
  halves: [],
  to_account_id: null,
  duplicate_of: null,
  ...more,
});
const food = { id: "food", name: "Eating out", emoji: "🍔" };
const fuel = { id: "fuel", name: "Fuel", emoji: "⛽" };

test("a prediction is confirmed, and its other suggestions are offered", () => {
  const question = questionOf(
    card({ category: food, suggestions: [fuel] }),
    accounts,
  );
  expect(question.ask).toBe("Is this Eating out?");
  expect(question.yes?.answer).toEqual({ kind: "confirm", ids: ["t1"] });
  expect(question.categories).toEqual([fuel]);
  expect(question.canChoose).toBe(true);
  expect(question.no).toBeNull();
});

test("a kind the plan has no category for is offered, not created", () => {
  const add = { kind: "groceries", name: "Groceries", emoji: "🛒" } as const;
  const question = questionOf(card({ add }), accounts);
  expect(question.ask).toBe("Add Groceries for this?");
  expect(question.yes).toEqual({
    label: "Add Groceries",
    answer: { kind: "add", ids: ["t1"], category: add },
  });
});

test("with nothing predicted there's nothing to say yes to", () => {
  const question = questionOf(card({}), accounts);
  expect(question.ask).toBe("What was this for?");
  expect(question.yes).toBeNull();
  expect(question.canChoose).toBe(true);
});

test("one possible half is a yes or no; of several, one is picked", () => {
  const one = questionOf(
    card({ ask: "transfer", halves: [tx("t2", "gt")] }),
    accounts,
  );
  expect(one.ask).toBe("Did you move this to GTBank?");
  expect(one.yes?.answer).toEqual({
    kind: "transfer",
    id: "t1",
    matchId: "t2",
  });
  expect(one.no?.answer).toEqual({ kind: "notTransfer", id: "t1" });

  const several = questionOf(
    card({ ask: "transfer", halves: [tx("t2", "gt"), tx("t3", "gt")] }),
    accounts,
  );
  expect(several.yes).toBeNull();
  expect(several.others.map((o) => o.answer)).toEqual([
    { kind: "transfer", id: "t1", matchId: "t2" },
    { kind: "transfer", id: "t1", matchId: "t3" },
  ]);
});

test("a cash withdrawal goes to the cash account", () => {
  const question = questionOf(
    card({ ask: "transfer", to_account_id: "cash" }),
    accounts,
  );
  expect(question.ask).toBe("Did this go into Wallet?");
  expect(question.yes?.answer).toEqual({
    kind: "transferTo",
    id: "t1",
    accountId: "cash",
  });
});

test("money back is a refund, or income", () => {
  const question = questionOf(
    card({ ask: "refund", suggestions: [food, fuel] }),
    accounts,
  );
  expect(question.ask).toBe("Is this a refund for Eating out?");
  expect(question.yes?.answer).toEqual({
    kind: "categorise",
    ids: ["t1"],
    categoryId: "food",
  });
  expect(question.no?.answer).toEqual({
    kind: "categorise",
    ids: ["t1"],
    categoryId: null,
  });
  expect(question.categories).toEqual([fuel]);
  const predicted = questionOf(
    card({ ask: "refund", category: food }),
    accounts,
  );
  expect(predicted.yes?.answer).toEqual({ kind: "confirm", ids: ["t1"] });
});

test("a possible duplicate shows the other one", () => {
  const question = questionOf(
    card({ ask: "duplicate", duplicate_of: tx("t0") }),
    accounts,
  );
  expect(question.others).toEqual([{ tx: tx("t0") }]);
  expect(question.yes?.answer).toEqual({
    kind: "duplicate",
    id: "t1",
    same: true,
  });
  expect(question.no?.answer).toEqual({
    kind: "duplicate",
    id: "t1",
    same: false,
  });
});

test("a group's answer says how many it settles", () => {
  const offer = { category: food, suggestions: [], add: null };
  expect(yesFor(offer, ["a", "b", "c"])?.label).toBe("Confirm 3");
  expect(yesFor(offer, ["a"])?.label).toBe("Confirm");
  expect(yesFor({ ...offer, category: null }, ["a"])).toBeNull();
});
