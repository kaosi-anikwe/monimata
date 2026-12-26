// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The files a plan is exported to. They hold the user's transactions as plain
 * text, so each one lasts only until the next, the app's next start or signing
 * out. It can't go straight after sharing: the app that took it may still be
 * reading.
 */
import { Directory, File, Paths } from "expo-file-system";
import { useEffect } from "react";

import { useSession } from "@/lib/auth/session";

import { lagosClock } from "./month";

const folder = () => new Directory(Paths.cache, "exports");

function clearExports(): void {
  const exports = folder();
  if (exports.exists) exports.delete();
}

/** Mount once, in the root layout: a plan can be exported from the paywall. */
export function useClearExports(): void {
  const userId = useSession((state) => state.userId);
  useEffect(() => {
    clearExports();
    return clearExports;
  }, [userId]);
}

/** Without this mark first, Excel reads "₦" and names with accents wrong. */
const UTF8_MARK = "\ufeff";

/** Saves a plan's spreadsheet and says where. */
export function writeExport(planName: string, csv: string): string {
  clearExports();
  const exports = folder();
  exports.create({ intermediates: true });
  const name = planName
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  const today = lagosClock().toISOString().slice(0, 10);
  const file = new File(
    exports,
    `${[name, "transactions", today].filter(Boolean).join("-")}.csv`,
  );
  file.create();
  file.write(csv.startsWith(UTF8_MARK) ? csv : UTF8_MARK + csv);
  return file.uri;
}
