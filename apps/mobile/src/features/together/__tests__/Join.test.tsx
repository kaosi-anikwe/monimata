// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** An invite: its link, what it says, and joining, signed in or not. */
import type { InvitePreview } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { useOnboarding } from "@/features/onboarding";
import { resetOnboarding } from "@/features/onboarding/store";
import { useTransactionNotice } from "@/features/transactions/notice";
import { signIn, signOut, useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import {
  ada,
  bayo,
  createAuthHub,
  PASSWORD,
  type AuthHub,
} from "@/test/authHub";
import { resetRouter, router } from "@/test/router";
import { api, server, settleQueries, startMswServer } from "@/test/server";
import { ThemeProvider } from "@/ui";

import {
  forgetInvite,
  useOpenJoinedPlan,
  useOpenPendingInvite,
  usePendingInvite,
} from "../pending";
import { inviteRouteOf } from "../links";
import { JoinScreen } from "../screens/JoinScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

let hub: AuthHub;

beforeEach(async () => {
  hub = createAuthHub();
  server.use(...hub.handlers);
  await signOut();
  forgetInvite();
  usePendingInvite.setState({ joined: null });
  resetOnboarding();
  queryClient.clear();
  resetRouter();
  router.params = { code: "abc" };
  useTransactionNotice.setState({ notice: null });
});

afterEach(() => settleQueries(queryClient));

const show = (ui = <JoinScreen />) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );
const press = (id: string) => fireEvent.press(screen.getByTestId(id));

test.each([
  ["https://monimata.ng/join?code=a-b_1", "/join?code=a-b_1"],
  ["https://www.monimata.ng/join/?from=x&code=abc#top", "/join?code=abc"],
  ["https://monimata.ng/join", null],
  ["https://evil.example/join?code=abc", null],
])("%s opens %s", (path, to) => {
  expect(inviteRouteOf(path)).toBe(to);
});

test("joins a plan and opens it, on its owner's subscription", async () => {
  const plan = hub.invite("abc", ada, "Home");
  await signIn({ email: bayo.email, password: PASSWORD });
  await show();
  expect(
    await screen.findByText("Ada wants to share “Home” with you"),
  ).toBeTruthy();
  await press("join-yes");
  await waitFor(() => expect(useSession.getState().planId).toBe(plan.id));
  expect(router.calls).toEqual([["dismissTo", "/"]]);
  expect(useTransactionNotice.getState().notice?.message).toBe(
    "You're in Home.",
  );
});

test("signed out, it waits for them to sign up, and then opens", async () => {
  hub.invite("abc", ada, "Home");
  await show();
  await fireEvent.press(await screen.findByTestId("join-sign-up"));
  expect(useOnboarding.getState().step).toBe("createAccount");
  expect(router.calls).toEqual([["dismissTo", "/onboarding"]]);
  expect(usePendingInvite.getState().code).toBe("abc");

  // Someone with no plan and no subscription, as after signing up.
  hub.lapse(bayo.id);
  hub.plans.set(bayo.id, []);
  await act(() => signIn({ email: bayo.email, password: PASSWORD }));
  router.calls = [];
  function Root({ ready }: { ready: boolean }) {
    useOpenPendingInvite(ready);
    return null;
  }
  const root = await show(<Root ready={false} />);
  expect(router.calls).toEqual([]);
  await root.unmount();
  await show(<Root ready />);
  expect(router.calls).toEqual([
    ["navigate", { pathname: "/join", params: { code: "abc" } }],
  ]);

  await show();
  await fireEvent.press(await screen.findByTestId("join-yes"));
  await waitFor(() =>
    expect(useSession.getState().accessUntil).toBeGreaterThan(Date.now()),
  );
  // Already chosen when the token lets them in, so the app opens on it.
  expect(useSession.getState().planId).not.toBeNull();
  expect(useSession.getState().ownAccessUntil).toBeNull();
  // Joined, so it doesn't open again, and the app opens saying where they are.
  expect(usePendingInvite.getState()).toEqual({ code: null, joined: "Home" });

  // The page gives way once the app's screens are there, and only once.
  router.calls = [];
  function App({ inApp }: { inApp: boolean }) {
    useOpenJoinedPlan(inApp);
    return null;
  }
  const app = await show(<App inApp={false} />);
  expect(router.calls).toEqual([]);
  await app.unmount();
  await show(<App inApp />);
  expect(router.calls).toEqual([["dismissTo", "/"]]);
  expect(usePendingInvite.getState().joined).toBeNull();
});

test("Not now forgets it", async () => {
  hub.invite("abc", ada, "Home");
  usePendingInvite.setState({ code: "abc" });
  await signIn({ email: bayo.email, password: PASSWORD });
  await show();
  await fireEvent.press(await screen.findByTestId("join-no"));
  expect(usePendingInvite.getState().code).toBeNull();
  expect(router.calls).toEqual([["dismissTo", "/"]]);
});

const says = (invite: Partial<InvitePreview>) =>
  server.use(
    api.get("/invites/{code}", ({ response }) =>
      response(200).json({
        plan_name: "Home",
        owner_name: "Ada",
        state: "open",
        plan_id: null,
        accounts_in_both: [],
        ...invite,
      }),
    ),
  );

test("names the accounts joining closes in their own plan", async () => {
  says({ accounts_in_both: ["My OPay"] });
  await signIn({ email: bayo.email, password: PASSWORD });
  await show();
  expect(await screen.findByText("My OPay is already in it")).toBeTruthy();
  expect(screen.getByText(/Joining closes it in your own plan/)).toBeTruthy();
});

test.each([
  ["used", "This invite has been used"],
  ["expired", "This invite has expired"],
  ["paused", "You can't join just yet"],
] as const)(
  "one that's %s says so, and can't be joined",
  async (state, title) => {
    says({ state });
    await show();
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.queryByTestId("join-sign-up")).toBeNull();
  },
);

test("one that's already theirs opens the plan", async () => {
  says({ state: "used", plan_id: "plan-9" });
  await signIn({ email: bayo.email, password: PASSWORD });
  await show();
  await fireEvent.press(await screen.findByRole("button", { name: "Open it" }));
  expect(useSession.getState().planId).toBe("plan-9");
});

test("a cancelled one asks for another", async () => {
  await show();
  expect(await screen.findByText("This invite doesn't work")).toBeTruthy();
});
