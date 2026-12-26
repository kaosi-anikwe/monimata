// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Reorder (7h): categories move within their group, groups move among
 * themselves, and Save sends the whole layout at once.
 */
import type { CategoryLayout } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { budget } from "@/test/budget";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { currentMonth } from "../month";
import { ReorderScreen } from "../screens/ReorderScreen";
import { usePlanView } from "../store";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
// SwiftUI's list can't run under Jest; Android's list is ours, and reports
// moves through the same contract.
jest.mock("@/ui/patterns/ReorderList", () =>
  jest.requireActual("@/ui/patterns/ReorderList.android"),
);

startMswServer();

const MONTH = currentMonth();
let saved: CategoryLayout | null = null;

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  saved = null;
  usePlanView.setState({ month: MONTH });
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
    api.get("/plans/{plan_id}/budget", ({ response }) =>
      response(200).json(budget(MONTH)),
    ),
    api.put(
      "/plans/{plan_id}/categories/order",
      async ({ request, response }) => {
        saved = (await request.json()) as CategoryLayout;
        return response(204).empty();
      },
    ),
  );
});

afterEach(() => settleQueries(queryClient));

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>
          <ReorderScreen />
        </ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
  await screen.findByTestId("reorder-rent");
}

const moveDown = (id: string) =>
  fireEvent(screen.getByTestId(`reorder-${id}`), "accessibilityAction", {
    nativeEvent: { actionName: "down" },
  });

test("saves categories moved within their group, hidden ones kept", async () => {
  await show();
  expect(screen.queryByTestId("reorder-old")).toBeNull();
  await moveDown("rent");
  await fireEvent.press(screen.getByTestId("reorder-save"));
  await waitFor(() =>
    expect(saved).toEqual({
      groups: [
        { id: "bills", category_ids: ["internet", "rent", "insurance", "old"] },
        { id: "everyday", category_ids: ["eating-out"] },
        { id: "archived", category_ids: [] },
      ],
    }),
  );
  await waitFor(() => expect(router.calls).toContainEqual(["back", undefined]));
});

test("moves groups in Groups mode", async () => {
  await show();
  await fireEvent.press(screen.getByRole("tab", { name: "Groups" }));
  await moveDown("bills");
  await fireEvent.press(screen.getByTestId("reorder-save"));
  await waitFor(() =>
    expect(saved?.groups.map((g) => g.id)).toEqual([
      "everyday",
      "bills",
      "archived",
    ]),
  );
});
