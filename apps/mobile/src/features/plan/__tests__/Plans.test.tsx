// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Several plans: the page that lists them, opening another, and making one
 * more from this plan's categories or a basic set.
 */
import type { PlanSummary } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { HttpResponse } from "msw";
import type { ReactElement } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { say, useTransactionNotice } from "@/features/transactions/notice";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { plansQuery } from "@/lib/plan/plans";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { Text, ThemeProvider } from "@/ui";

import { useLockedPlan } from "../api/plan";
import { addMonths, currentMonth } from "../month";
import { NewPlanScreen } from "../screens/NewPlanScreen";
import { PlansScreen } from "../screens/PlansScreen";
import { usePlanView } from "../store";
import { openPlan } from "../switching";
import { recordChange, useUndoStack } from "../undo";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

const summary = (id: string, name: string, currency: string): PlanSummary => ({
  id,
  name,
  currency,
  role: "owner",
  member_count: 1,
  owner_name: "Ada Obi",
  is_locked: false,
  created_at: "2026-01-01T09:00:00Z",
});

let plans: PlanSummary[];
let posted: unknown[];

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  posted = [];
  plans = [summary(PLAN_ID, "Home", "NGN"), summary("plan-2", "Travel", "USD")];
  useUndoStack.setState({ done: [], undone: [], notice: null });
  useTransactionNotice.setState({ notice: null });
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  const until = Math.floor(Date.now() / 1000) + 3600;
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: until, acc: until, own: until }),
  );
  const full = (plan: PlanSummary) => ({
    ...plan,
    has_transactions: true,
    members: [],
  });
  server.use(
    api.get("/plans", ({ response }) => response(200).json(plans)),
    api.get("/plans/{plan_id}", ({ params, response }) =>
      response(200).json(full(plans.find((p) => p.id === params.plan_id)!)),
    ),
    api.post("/plans", async ({ request, response }) => {
      const body = await request.json();
      posted.push(body);
      const made = summary("plan-3", body.name ?? "", body.currency ?? "NGN");
      plans = [...plans, made];
      return response(201).json(full(made));
    }),
  );
});

afterEach(() => settleQueries(queryClient));

const show = (ui: ReactElement) =>
  render(
    <GestureHandlerRootView>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>{ui}</ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>,
  );
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const said = () => useTransactionNotice.getState().notice?.message;
const planId = () => useSession.getState().planId;

describe("the Plans page", () => {
  test("lists each plan with its currency, and opens the one tapped", async () => {
    await show(<PlansScreen />);
    expect(await screen.findByText("Home")).toBeTruthy();
    expect(screen.getByText("Nigerian Naira (₦ NGN)")).toBeTruthy();
    expect(screen.getByText("Travel")).toBeTruthy();
    expect(screen.getByText(/USD\)$/)).toBeTruthy();
    await press("plan-plan-2");
    expect(planId()).toBe("plan-2");
    expect(said()).toBe("Switched to Travel");
    expect(router.calls).toEqual([["dismissTo", "/"]]);
  });

  test("tapping the open one only goes back to it", async () => {
    await show(<PlansScreen />);
    await screen.findByText("Home");
    await press(`plan-${PLAN_ID}`);
    expect(planId()).toBe(PLAN_ID);
    expect(said()).toBeUndefined();
    expect(router.calls).toEqual([["dismissTo", "/"]]);
  });

  test("New plan opens its page", async () => {
    await show(<PlansScreen />);
    await screen.findByText("Home");
    await press("plans-new");
    expect(router.calls).toEqual([["push", "/new-plan"]]);
  });

  test("can try again when the plans don't load", async () => {
    let fails = true;
    server.use(
      api.get("/plans", ({ response }) =>
        fails
          ? response.untyped(HttpResponse.json({}, { status: 404 }))
          : response(200).json(plans),
      ),
    );
    await show(<PlansScreen />);
    await screen.findByText("Your plans didn't load");
    fails = false;
    await fireEvent.press(screen.getByText("Try again"));
    expect(await screen.findByText("Travel")).toBeTruthy();
  });
});

describe("a new plan", () => {
  const named = async (name: string) => {
    await waitFor(() => expect(screen.getByText("Same as Home")).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId("new-plan-name"), name);
  };

  test("starts with this plan's currency and categories, then opens", async () => {
    await show(<NewPlanScreen />);
    await waitFor(() => expect(screen.getByText("Same as Home")).toBeTruthy());
    expect(screen.getByTestId("new-plan-save")).toBeDisabled();
    await named(" Business ");
    await press("new-plan-save");
    await waitFor(() => expect(router.calls).toEqual([["dismissTo", "/"]]));
    expect(planId()).toBe("plan-3");
    expect(posted).toEqual([
      { name: "Business", currency: "NGN", categories_from: PLAN_ID },
    ]);
    expect(said()).toBe("Business is ready");
    // As the page leaves, it still says what the plan started from.
    expect(screen.getByText("Same as Home")).toBeTruthy();
  });

  test("can start with a basic set", async () => {
    await show(<NewPlanScreen />);
    await named("Business");
    await press("new-plan-basic");
    await press("new-plan-save");
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted).toEqual([
      { name: "Business", currency: "NGN", categories_from: null },
    ]);
  });

  test("for an account, starts on its currency and goes back to it", async () => {
    router.params = { currency: "GHS" };
    await show(<NewPlanScreen />);
    await named("Accra");
    await press("new-plan-save");
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted).toEqual([
      { name: "Accra", currency: "GHS", categories_from: PLAN_ID },
    ]);
    await waitFor(() => expect(router.calls).toEqual([["back", undefined]]));
    expect(planId()).toBe("plan-3");
  });

  test("for another currency, waits for one to be picked", async () => {
    router.params = { another: "1" };
    await show(<NewPlanScreen />);
    await named("Accra");
    expect(screen.getByTestId("new-plan-save")).toBeDisabled();
    await press("new-plan-currency");
    await fireEvent.changeText(screen.getByLabelText("Search"), "GHS");
    await fireEvent.press(screen.getByLabelText(/, GHS$/));
    expect(screen.getByTestId("new-plan-save")).toBeEnabled();
  });

  test("says why it couldn't be made, and stays", async () => {
    const detail = "You need a subscription for that.";
    server.use(
      api.post("/plans", ({ response }) =>
        response.untyped(HttpResponse.json({ detail }, { status: 409 })),
      ),
    );
    await show(<NewPlanScreen />);
    await named("Business");
    await press("new-plan-save");
    expect(await screen.findByText(detail)).toBeTruthy();
    expect(planId()).toBe(PLAN_ID);
    expect(router.calls).toEqual([]);
  });
});

describe("opening another plan", () => {
  beforeEach(() => {
    queryClient.setQueryData(plansQuery.queryKey, plans);
  });

  test("starts on this month, without the last plan's messages", async () => {
    usePlanView.setState({ month: addMonths(currentMonth(), -2) });
    await act(async () => {
      recordChange(PLAN_ID, "change-1", "Assigned to Rent");
      say("Filed under Food");
    });
    expect(useUndoStack.getState().notice).not.toBeNull();
    await act(async () => {
      expect(openPlan("plan-2")).toBe(true);
    });
    expect(usePlanView.getState().month).toBe(currentMonth());
    expect(useUndoStack.getState().notice).toBeNull();
    expect(said()).toBe("Switched to Travel");
  });

  test("does nothing for the open plan, or for no plan", () => {
    expect(openPlan(PLAN_ID)).toBe(false);
    expect(openPlan(null)).toBe(false);
    expect(said()).toBeUndefined();
  });
});

describe("a locked plan", () => {
  const shared = (over: Partial<PlanSummary> = {}): PlanSummary => ({
    ...summary("plan-2", "Family", "NGN"),
    role: "member",
    member_count: 2,
    owner_name: "Bayo",
    ...over,
  });

  test("says why when it's tapped, and who can open it", async () => {
    plans = [plans[0]!, shared({ is_locked: true })];
    await show(<PlansScreen />);
    expect(
      await screen.findByText("Locked: Bayo's subscription has ended"),
    ).toBeTruthy();
    await press("plan-plan-2");
    expect(planId()).toBe(PLAN_ID);
    expect(screen.getByText("“Family” is locked")).toBeTruthy();
    expect(screen.getByText(/Bayo can renew, or hand it over/)).toBeTruthy();
    // Subscribing wouldn't open it: it isn't theirs.
    expect(screen.queryByTestId("locked-subscribe")).toBeNull();
    await press("locked-together");
    expect(router.calls).toEqual([
      ["push", { pathname: "/together", params: { plan: "plan-2" } }],
    ]);
  });

  test("of their own opens by subscribing", async () => {
    plans = [{ ...plans[0]!, is_locked: true }, shared()];
    await show(<PlansScreen />);
    expect(
      await screen.findByText("Locked: your subscription has ended"),
    ).toBeTruthy();
    expect(screen.getByText("Shared by Bayo")).toBeTruthy();
    await press(`plan-${PLAN_ID}`);
    // Nobody shares it, so there's nobody to hand it to.
    expect(screen.queryByTestId("locked-together")).toBeNull();
    await press("locked-subscribe");
    expect(router.calls).toEqual([
      ["push", { pathname: "/subscribe", params: { plan: PLAN_ID } }],
    ]);
  });

  function Watch() {
    const locked = useLockedPlan();
    return <Text>{locked ? "locked" : "open"}</Text>;
  }

  test("gives way to one that isn't", async () => {
    plans = [{ ...plans[0]!, is_locked: true }, shared()];
    await show(<Watch />);
    await waitFor(() => expect(planId()).toBe("plan-2"));
    expect(said()).toBe("Home is locked, so this is Family instead.");
    expect(screen.getByText("open")).toBeTruthy();
  });

  test("stops the app when there's no other", async () => {
    plans = [shared({ id: PLAN_ID, is_locked: true })];
    await show(<Watch />);
    expect(await screen.findByText("locked")).toBeTruthy();
    expect(planId()).toBe(PLAN_ID);
  });
});

test("a plan of their own needs their own subscription", async () => {
  useSession.setState({ ownAccessUntil: null });
  plans = [
    {
      ...plans[0]!,
      name: "Family",
      role: "member",
      member_count: 2,
      owner_name: "Bayo",
    },
  ];
  await show(<NewPlanScreen />);
  expect(await screen.findByText(/“Family” is free for you/)).toBeTruthy();
  expect(screen.queryByTestId("new-plan-save")).toBeNull();
  await press("new-plan-subscribe");
  expect(router.calls).toEqual([["push", "/subscribe"]]);
  // Once they've subscribed, it's here.
  await act(() =>
    useSession.setState({ ownAccessUntil: Date.now() + 86_400_000 }),
  );
  expect(screen.getByTestId("new-plan-save")).toBeTruthy();
});
