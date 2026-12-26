// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The app with several plans: a tab starts afresh on another one. */
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { useState, type Context, type ReactNode } from "react";
import { Text } from "react-native";

import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import { saveAccessToken } from "@/lib/auth/tokens";
import { ada, fakeJwt } from "@/test/authHub";
import { api, server, startMswServer } from "@/test/server";

import { PerPlan } from "../PerPlan";
import { usePlanNames, usePlans } from "../plans";

startMswServer();

const plan = (id: string, name: string) => ({
  id,
  name,
  currency: "NGN",
  role: "owner" as const,
  member_count: 1,
  owner_name: "Ada Obi",
  is_locked: false,
  created_at: "2026-01-01T09:00:00Z",
});

beforeEach(async () => {
  queryClient.clear();
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: "one",
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
});

/** The tab on show, and the tabs waiting to hear they're shown. */
const mockTabs = {
  selected: "plan",
  onFocus: {} as Record<string, () => void>,
};

jest.mock("expo-router", () => {
  const { createContext, useContext } =
    jest.requireActual<typeof import("react")>("react");
  const Tab = createContext("");
  const routes = [{ key: "plan" }, { key: "accounts" }];
  const navigations = new Map(
    routes.map(({ key }) => [
      key,
      {
        getState: () => ({
          routes,
          index: routes.findIndex((route) => route.key === mockTabs.selected),
        }),
        addListener: (_: "focus", listener: () => void) => {
          mockTabs.onFocus[key] = listener;
          return () => delete mockTabs.onFocus[key];
        },
      },
    ]),
  );
  return {
    Tab,
    useRoute: () => ({ key: useContext(Tab) }),
    useNavigation: () => navigations.get(useContext(Tab)),
  };
});
const { Tab } = jest.requireMock<{ Tab: Context<string> }>("expo-router");

function Search({ of }: { of: string }) {
  const [text, setText] = useState(`${of}: nothing typed`);
  return <Text onPress={() => setText(`${of}: shoprite`)}>{text}</Text>;
}

test("opening another plan starts each tab afresh, a hidden one when shown", async () => {
  await render(
    <>
      {["plan", "accounts"].map((tab) => (
        <Tab.Provider key={tab} value={tab}>
          <PerPlan>
            <Search of={tab} />
          </PerPlan>
        </Tab.Provider>
      ))}
    </>,
  );
  await fireEvent.press(screen.getByText("plan: nothing typed"));
  await fireEvent.press(screen.getByText("accounts: nothing typed"));
  expect(screen.getByText("plan: shoprite")).toBeTruthy();

  await act(async () => useSession.setState({ planId: "two" }));
  expect(screen.getByText("plan: nothing typed")).toBeTruthy();
  expect(screen.queryByText(/^accounts/)).toBeNull();

  mockTabs.selected = "accounts";
  await act(async () => mockTabs.onFocus.accounts!());
  expect(screen.getByText("accounts: nothing typed")).toBeTruthy();
  // The tab left behind stays as it was.
  expect(screen.getByText("plan: nothing typed")).toBeTruthy();
});

test("plans are named only when there are several to tell apart", async () => {
  let plans = [plan("one", "Home")];
  server.use(api.get("/plans", ({ response }) => response(200).json(plans)));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(
    () => ({ names: usePlanNames(), plans: usePlans() }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.plans.data).toHaveLength(1));
  expect([...result.current.names]).toEqual([]);

  plans = [plan("one", "Home"), plan("two", "Travel")];
  await act(() => queryClient.invalidateQueries());
  await waitFor(() =>
    expect([...result.current.names]).toEqual([
      ["one", "Home"],
      ["two", "Travel"],
    ]),
  );
});
