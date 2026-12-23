import { destinationOf, stacks } from "../destination";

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

test("an account's nudge opens the account; others open Accounts", () => {
  expect(destinationOf("accounts", { accountId: "acc-1" })).toEqual({
    pathname: "/account/[id]",
    params: { id: "acc-1" },
  });
  expect(destinationOf("accounts")).toBe("/accounts");
});

test("one about a transaction opens it; others open the list, on top", () => {
  const to = destinationOf("transaction", { transactionId: "tx-1" });
  expect(to).toEqual({ pathname: "/transaction/[id]", params: { id: "tx-1" } });
  expect(destinationOf("transactions")).toBe("/transactions");
  expect(stacks("/transactions")).toBe(true);
  expect(stacks("/accounts")).toBe(false);
});
