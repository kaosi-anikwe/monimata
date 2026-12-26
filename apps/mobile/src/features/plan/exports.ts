/**
 * The files a plan is exported to. They hold the user's transactions as plain
 * text, so each one lasts only until the next, the app's next start or signing
 * out. It can't go straight after sharing: the app that took it may still be
 * reading.
 */
import { Directory, File, Paths } from "expo-file-system";
import { useEffect } from "react";

import { lagosClock } from "./month";

const folder = () => new Directory(Paths.cache, "exports");

function clearExports(): void {
  const exports = folder();
  if (exports.exists) exports.delete();
}

/** Mount once, in the signed-in app: signing out unmounts it. */
export function useClearExports(): void {
  useEffect(() => {
    clearExports();
    return clearExports;
  }, []);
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
