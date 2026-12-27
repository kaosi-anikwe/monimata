// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The Subscription page: what it says of each kind, changing between monthly
 * and yearly, and what it opens. */
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { AppState, Linking, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import type { Subscription } from "@/lib/auth/types";
import { dayOf } from "@/lib/purchases/subscription";
import { queryClient } from "@/lib/query/queryClient";
import { ada, createAuthHub, type AuthHub } from "@/test/authHub";
import { resetStore, store } from "@/test/purchases";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { SubscriptionScreen } from "../screens/SubscriptionScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("@/lib/config", () => ({
  ...jest.requireActual<typeof import("@/lib/config")>("@/lib/config"),
  revenueCatApiKey: "test_key",
}));

startMswServer();
afterEach(async () => {
  await settleQueries(queryClient);
  jest.restoreAllMocks();
});

const DAY = 86_400_000;
const inTenDays = dayOf(new Date(Date.now() + 10 * DAY));
let hub: AuthHub;

beforeEach(async () => {
  resetRouter();
  resetStore();
  queryClient.clear();
  jest.replaceProperty(Platform, "OS", "android");
  hub = createAuthHub();
  hub.subscribe(ada.id, 10);
  await saveAccessToken(hub.issueTokens(ada.id).access_token);
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 10 * DAY,
    ownAccessUntil: Date.now() + 10 * DAY,
  });
  server.use(
    api.get("/plans", ({ response }) =>
      response(200).json([
        {
          id: PLAN_ID,
          name: "Home",
          currency: "NGN",
          role: "member",
          member_count: 2,
          owner_name: "Bayo Ade",
          is_locked: false,
          created_at: "2026-01-01T09:00:00Z",
        },
      ]),
    ),
    // After the plans above: it has an answer for them too.
    ...hub.handlers,
  );
});

async function open(more: Partial<Subscription>) {
  hub.describe(ada.id, {
    store: "play_store",
    product_id: "monimata:monthly",
    period_type: "normal",
    ...more,
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>
          <SubscriptionScreen />
        </ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

test("a free trial: when it ends, and what it costs then", async () => {
  await open({ period_type: "trial", product_id: "monimata:yearly" });
  expect(await screen.findByLabelText("Billing, Yearly")).toBeOnTheScreen();
  expect(
    screen.getByLabelText(`Free trial ends, ${inTenDays}`),
  ).toBeOnTheScreen();
  expect(
    await screen.findByLabelText("Then, ₦45,000 a year"),
  ).toBeOnTheScreen();
});

test("changing to yearly, charged from the next renewal", async () => {
  await open({});
  expect(
    await screen.findByLabelText(`Renews, ${inTenDays}`),
  ).toBeOnTheScreen();
  expect(
    await screen.findByText(
      `₦45,000 a year. You pay nothing until ${inTenDays}.`,
    ),
  ).toBeOnTheScreen();
  store().onPurchase = () =>
    hub.describe(ada.id, { product_id: "monimata:yearly" });
  await fireEvent.press(screen.getByTestId("subscription-change"));
  expect(await screen.findByLabelText("Billing, Yearly")).toBeOnTheScreen();
  expect(store().purchases).toEqual(["monimata_yearly"]);
  expect(store().replaced).toBe("monimata");
});

test("backing out of the change says nothing; a failed one says why", async () => {
  await open({});
  store().failNext = { userCancelled: true };
  await fireEvent.press(await screen.findByTestId("subscription-change"));
  await waitFor(() => expect(store().failNext).toBeNull());
  expect(screen.getByText(/You pay nothing until/)).toBeOnTheScreen();
  store().failNext = { code: "2" };
  await fireEvent.press(screen.getByTestId("subscription-change"));
  expect(
    await screen.findByText("The store had a problem. Try again in a moment."),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText("Billing, Monthly")).toBeOnTheScreen();
});

test("cancelled: when it ends, and back to the store to subscribe again", async () => {
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
  await open({ will_renew: false });
  expect(await screen.findByLabelText(`Ends, ${inTenDays}`)).toBeOnTheScreen();
  expect(screen.getByText(/You've cancelled/)).toBeOnTheScreen();
  expect(screen.queryByTestId("subscription-change")).toBeNull();
  await fireEvent.press(screen.getByText("Subscribe again"));
  expect(openURL).toHaveBeenCalledWith(
    expect.stringContaining("play.google.com"),
  );
});

test("a failed payment isn't called a cancellation", async () => {
  await open({ will_renew: false, billing_issue: true });
  expect(
    await screen.findByText(
      `Google Play couldn't take your payment. Fix it by ${inTenDays} to keep your plans open.`,
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText("Fix your payment")).toBeOnTheScreen();
  expect(screen.queryByText(/You've cancelled/)).toBeNull();
});

test("one from the App Store is changed there", async () => {
  await open({ store: "app_store", product_id: "monimata_monthly" });
  expect(await screen.findByText("Manage in the App Store")).toBeOnTheScreen();
  expect(screen.queryByTestId("subscription-change")).toBeNull();
});

test("what they did in the store shows when they're back", async () => {
  const listen = jest.spyOn(AppState, "addEventListener");
  await open({});
  await screen.findByLabelText(`Renews, ${inTenDays}`);
  hub.describe(ada.id, { will_renew: false });
  listen.mock.calls.forEach(([, back]) => back("active"));
  expect(await screen.findByLabelText(`Ends, ${inTenDays}`)).toBeOnTheScreen();
});

test("covered by someone else's: whose, and a way to have one", async () => {
  await open({ active: false, access_until: null, store: null });
  expect(
    await screen.findByText(/^Bayo Ade's subscription covers/),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("subscription-subscribe"));
  expect(router.calls).toEqual([["push", "/subscribe"]]);
});
