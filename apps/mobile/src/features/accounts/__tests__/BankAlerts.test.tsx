// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { resetRouter } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { BankAlertsScreen } from "../screens/BankAlertsScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-file-system", () => {
  const written: Record<string, string> = {};
  class File {
    uri: string;
    constructor(_dir: unknown, name: string) {
      this.uri = `file:///cache/${name}`;
    }
    create() {}
    write(text: string) {
      written[this.uri] = text;
    }
  }
  return { File, Paths: { cache: "cache" }, written };
});

startMswServer();

let filterBanks: string[] = [];

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  filterBanks = [];
  jest.mocked(Clipboard.setStringAsync).mockClear();
  jest.mocked(Sharing.shareAsync).mockClear();
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  server.use(
    api.get("/alerts/forwarding", ({ response }) =>
      response(200).json({ address: "ada-3f2a@monimata.ng" }),
    ),
    api.get("/accounts/supported-banks", ({ response }) =>
      response(200).json([
        { slug: "opay", name: "OPay", channels: ["email"], logo_url: null },
        {
          slug: "firstbank",
          name: "First Bank",
          channels: ["email"],
          logo_url: null,
        },
        { slug: "kuda", name: "Kuda", channels: ["statement"], logo_url: null },
      ]),
    ),
    api.get("/plans/{plan_id}/accounts", ({ response }) =>
      response(200).json([
        {
          id: "op",
          name: "OPay",
          account_type: "savings",
          institution: "OPay",
          bank_slug: "opay",
          logo_url: null,
          account_number_last4: "4321",
          currency: "NGN",
          balance: 0,
          bank_balance: null,
          bank_balance_at: null,
          bank_difference: 0,
          start_date: "2026-12-01",
          note: null,
          reconciled_at: null,
          closed_at: null,
          exclude_from_net_worth: false,
          transaction_count: 0,
          created_at: "2026-12-01T09:00:00Z",
        },
      ]),
    ),
    api.get("/accounts/gmail-filter", ({ query }) => {
      filterBanks = query.getAll("bank_slugs");
      return new Response("<feed/>", {
        headers: { "Content-Type": "application/xml" },
      });
    }),
  );
});

afterEach(() => settleQueries(queryClient));

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BankAlertsScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

test("copies the forwarding address", async () => {
  await show();
  expect(await screen.findByText("ada-3f2a@monimata.ng")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("bank-alerts-copy"));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith("ada-3f2a@monimata.ng");
  expect(await screen.findByText("Copied")).toBeTruthy();
});

test("lists the banks MoniMata reads, ticks the user's, and saves a filter for the picked ones", async () => {
  await show();
  expect(await screen.findByTestId("bank-alerts-bank-firstbank")).toBeTruthy();
  expect(screen.queryByTestId("bank-alerts-bank-kuda")).toBeNull();
  await fireEvent.press(screen.getByTestId("bank-alerts-bank-firstbank"));
  await fireEvent.press(screen.getByTestId("bank-alerts-save"));
  await waitFor(() =>
    expect(filterBanks.sort()).toEqual(["firstbank", "opay"]),
  );
  await waitFor(() =>
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      "file:///cache/monimata-gmail-filter.xml",
      expect.objectContaining({ mimeType: "application/xml" }),
    ),
  );
});
