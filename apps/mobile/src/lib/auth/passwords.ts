// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The auth hub's password rules (its `app/core/passwords.py`), so the app can
 * show them as a live checklist. The hub enforces them; this only explains
 * them before the request is sent.
 */
export type PasswordRule = {
  id: "length" | "uppercase" | "number" | "special";
  label: string;
  test: (password: string) => boolean;
};

export const passwordRules: readonly PasswordRule[] = [
  {
    id: "length",
    label: "At least 8 characters",
    test: (p) => [...p].length >= 8,
  },
  {
    id: "uppercase",
    label: "At least one uppercase letter (A-Z)",
    test: (p) => /[A-Z]/.test(p),
  },
  {
    id: "number",
    label: "At least one number (0-9)",
    test: (p) => /[0-9]/.test(p),
  },
  {
    id: "special",
    label: "At least one special character (!@#&)",
    test: (p) => /[^A-Za-z0-9\s]/.test(p),
  },
];

/** bcrypt reads at most 72 bytes; the hub refuses longer passwords. */
const MAX_BYTES = 72;

export function passwordIsValid(password: string): boolean {
  return (
    passwordRules.every((rule) => rule.test(password)) &&
    new TextEncoder().encode(password).length <= MAX_BYTES
  );
}
