// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/* global __dirname, expect, test */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Metro tries every platform's name with one extension before it tries the
 * next, `.ts` before `.tsx`: `X.ts` is used in place of `X.android.tsx`, and
 * nothing says so.
 */
test("a per-platform file has the same extension as the file it replaces", () => {
  const src = join(__dirname, "../..");
  const shadowed = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(android|ios)\.tsx?$/.test(file))
    .filter((file) => {
      const base = join(src, file.replace(/\.(android|ios)\.tsx?$/, ""));
      const other = file.endsWith(".tsx") ? ".ts" : ".tsx";
      return existsSync(base + other);
    });
  expect(shadowed).toEqual([]);
});
