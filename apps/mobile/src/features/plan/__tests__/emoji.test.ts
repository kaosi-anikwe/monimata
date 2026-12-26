// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CATEGORY_EMOJIS, lastEmoji } from "../emoji";

test("keeps the last emoji typed, whole", () => {
  expect(lastEmoji("🍕")).toBe("🍕");
  expect(lastEmoji("abc🚗")).toBe("🚗");
  expect(lastEmoji("🚗🍕")).toBe("🍕");
  expect(lastEmoji("👍🏾")).toBe("👍🏾");
  expect(lastEmoji("👨‍👩‍👧")).toBe("👨‍👩‍👧");
  expect(lastEmoji("🇳🇬")).toBe("🇳🇬");
  expect(lastEmoji("🛡️")).toBe("🛡️");
});

test("nothing that isn't an emoji", () => {
  expect(lastEmoji("")).toBeNull();
  expect(lastEmoji("Rent")).toBeNull();
  expect(lastEmoji("12")).toBeNull();
});

test("the grid has no repeats", () => {
  expect(new Set(CATEGORY_EMOJIS).size).toBe(CATEGORY_EMOJIS.length);
});
