// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Reports of misread bank alerts. When the user corrects what MoniMata read,
 * they can tell the team which bank and which detail. The admin console keeps
 * the reports, not the API: no amount, description or account, and nothing
 * about who sent it.
 */
import type {
  Transaction,
  TransactionPatchPayload,
} from "@monimata/shared-types";
import { create } from "zustand";

import { authFetch } from "@/lib/api/client";
import { requestJson } from "@/lib/api/json";
import { appVersion, authUrl, requireUrl } from "@/lib/config";

export type MisreadDetail = "amount" | "date" | "direction";

/** Everything that would be sent, but for the bank's name, which is for show. */
export type Report = {
  bank: string;
  bankName: string;
  details: MisreadDetail[];
};

/** The report open in its sheet. */
export const useReport = create<{ report: Report | null }>()(() => ({
  report: null,
}));

/** What the user's changes say the alert was misread on. */
export function misread(
  tx: Transaction,
  changes: TransactionPatchPayload,
): MisreadDetail[] {
  if (tx.source !== "bank_alert") return [];
  return [
    ...(changes.amount != null ? (["amount"] as const) : []),
    ...(changes.date != null ? (["date"] as const) : []),
    ...(changes.type != null ? (["direction"] as const) : []),
  ];
}

export function sendReport({ bank, details }: Report): Promise<void> {
  return requestJson(authFetch, {
    method: "POST",
    url: `${requireUrl(authUrl, "EXPO_PUBLIC_CONSOLE_URL")}/alert-reports`,
    body: { bank, details, app_version: appVersion },
  });
}
