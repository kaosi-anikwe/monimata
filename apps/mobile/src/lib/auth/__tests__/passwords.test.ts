// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { passwordIsValid, passwordRules } from "../passwords";

const unmet = (password: string) =>
  passwordRules.filter((rule) => !rule.test(password)).map((rule) => rule.id);

test("each rule reports what a password is missing", () => {
  expect(unmet("")).toEqual(["length", "uppercase", "number", "special"]);
  expect(unmet("lowercase")).toEqual(["uppercase", "number", "special"]);
  expect(unmet("Abcdefg1")).toEqual(["special"]); // ggignore
  expect(unmet("Abcdef1!")).toEqual([]); // ggignore
});

test("spaces don't count as special characters", () => {
  expect(unmet("Abcdef1 x")).toEqual(["special"]);
});

test("length counts characters, not bytes", () => {
  expect(unmet("Ñaira1!é")).not.toContain("length");
});

test("a valid password meets every rule and fits bcrypt's 72 bytes", () => {
  expect(passwordIsValid("Abcdef1!")).toBe(true); // ggignore
  expect(passwordIsValid("Abcdefg1")).toBe(false); // ggignore
  expect(passwordIsValid(`A1!${"a".repeat(69)}`)).toBe(true);
  expect(passwordIsValid(`A1!${"a".repeat(70)}`)).toBe(false);
  // Three bytes each in UTF-8.
  expect(passwordIsValid(`A1!${"₦".repeat(23)}`)).toBe(true);
  expect(passwordIsValid(`A1!${"₦".repeat(24)}`)).toBe(false);
});
