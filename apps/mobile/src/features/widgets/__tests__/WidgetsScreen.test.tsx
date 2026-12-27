// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The Widgets page: which category one shows, and their background. */
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import { ada } from "@/test/authHub";
import { budget } from "@/test/budget";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { WidgetsScreen } from "../screens/WidgetsScreen";
import { useWidgetSettings } from "../settings";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();
afterEach(() => settleQueries(queryClient));

beforeEach(() => {
  queryClient.clear();
  userStorage(ada.id).clearAll();
  useSession.setState({ status: "signedOut", userId: null, planId: null });
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
  });
  server.use(
    api.get("/plans/{plan_id}", ({ response }) =>
      response(200).json({
        id: PLAN_ID,
        name: "Ada's plan",
        currency: "NGN",
        role: "owner",
        member_count: 1,
        owner_name: "Ada Obi",
        is_locked: false,
        has_transactions: true,
        created_at: "2026-01-01T09:00:00Z",
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budget(query.get("month") ?? "")),
    ),
  );
});

const open = () =>
  render(
    <GestureHandlerRootView>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <WidgetsScreen />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>,
  );

test("choosing a category, and going back to Ready to Assign", async () => {
  await open();
  expect(screen.getByText("Shows Ready to Assign")).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("widgets-category"));
  await fireEvent.press(await screen.findByTestId("category-rent"));
  expect(await screen.findByText("Shows 🏠 Rent")).toBeOnTheScreen();
  expect(useWidgetSettings.getState().categoryId).toBe("rent");

  await fireEvent.press(screen.getByTestId("widgets-category"));
  await fireEvent.press(await screen.findByTestId("category-none"));
  expect(await screen.findByText("Shows Ready to Assign")).toBeOnTheScreen();
});

test("only Android has a see-through background to choose", async () => {
  const { unmount } = await open();
  expect(screen.queryByTestId("widgets-opacity")).toBeNull();
  await unmount();

  jest.replaceProperty(Platform, "OS", "android");
  await open();
  expect(screen.getByTestId("widgets-opacity")).toBeOnTheScreen();
  jest.restoreAllMocks();
});
