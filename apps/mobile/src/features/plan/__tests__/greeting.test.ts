// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { greeting } from "../greeting";

test("greets by the time of day on the phone", () => {
  expect(greeting(new Date(2026, 11, 21, 11, 59))).toBe("Good morning");
  expect(greeting(new Date(2026, 11, 21, 12, 0))).toBe("Good afternoon");
  expect(greeting(new Date(2026, 11, 21, 17, 0))).toBe("Good evening");
});
