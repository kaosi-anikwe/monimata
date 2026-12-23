import { destinationOf, stacks } from "../destination";

test("a target nudge about a category opens the category", () => {
  const to = destinationOf("target", "rent");
  expect(to).toEqual({ pathname: "/category/[id]", params: { id: "rent" } });
  expect(stacks(to!)).toBe(true);
});

test("other nudges go back to their tab", () => {
  expect(destinationOf("target", null)).toBe("/");
  expect(destinationOf("budget")).toBe("/");
  expect(stacks("/")).toBe(false);
  expect(destinationOf("transactions")).toBeNull();
});

test("an account's nudge opens the account; others open Accounts", () => {
  expect(destinationOf("accounts", null, "acc-1")).toEqual({
    pathname: "/account/[id]",
    params: { id: "acc-1" },
  });
  expect(destinationOf("accounts")).toBe("/accounts");
});
