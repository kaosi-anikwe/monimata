import { destinationOf, stacks } from "../destination";

test("a target nudge about a category opens the category (Q126)", () => {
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
