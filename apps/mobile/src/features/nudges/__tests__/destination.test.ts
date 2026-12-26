// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { destinationOf, isInItsPlan, stacks } from "../destination";

test("a target nudge about a category opens the category", () => {
  const to = destinationOf("target", { categoryId: "rent" });
  expect(to).toEqual({ pathname: "/category/[id]", params: { id: "rent" } });
  expect(stacks(to!)).toBe(true);
});

test("other nudges go back to their tab", () => {
  expect(destinationOf("target", { categoryId: null })).toBe("/");
  expect(destinationOf("budget")).toBe("/");
  expect(stacks("/")).toBe(false);
  expect(destinationOf("settings")).toBeNull();
});

test("one about the user's AI key opens its settings", () => {
  expect(destinationOf("ai_settings")).toBe("/ai-settings");
  expect(stacks("/ai-settings")).toBe(true);
});

test("an account's nudge opens the account; others open Accounts", () => {
  expect(destinationOf("accounts", { accountId: "acc-1" })).toEqual({
    pathname: "/account/[id]",
    params: { id: "acc-1" },
  });
  expect(destinationOf("accounts")).toBe("/accounts");
});

test("one about a transaction opens it; others go to their tab", () => {
  const to = destinationOf("transaction", { transactionId: "tx-1" });
  expect(to).toEqual({ pathname: "/transaction/[id]", params: { id: "tx-1" } });
  expect(stacks(to!)).toBe(true);
  const list = destinationOf("transactions");
  expect(list).toEqual({
    pathname: "/transactions",
    params: { at: expect.any(String) },
  });
  expect(stacks(list!)).toBe(false);
  expect(stacks("/accounts")).toBe(false);
});

test("what's waiting for the user opens Review, on its card", () => {
  expect(destinationOf("review")).toBe("/review");
  const card = destinationOf("review", { transactionId: "tx-1" });
  expect(card).toEqual({ pathname: "/review", params: { first: "tx-1" } });
  expect(stacks(card!)).toBe(true);
});

test("one about who shares a plan opens that, without opening the plan", () => {
  expect(destinationOf("together", { planId: "plan-2" })).toEqual({
    pathname: "/together",
    params: { plan: "plan-2" },
  });
  expect(destinationOf("invite", { inviteCode: "abc" })).toEqual({
    pathname: "/join",
    params: { code: "abc" },
  });
  expect(destinationOf("invite")).toBeNull();
  expect(destinationOf("plans")).toBe("/plans");
  expect(["together", "invite", "plans"].filter(isInItsPlan)).toEqual([]);
  expect(isInItsPlan("accounts")).toBe(true);
});
