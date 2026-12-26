// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetMove } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { RecentMovesScreen } from "../screens/RecentMovesScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

const now = new Date();
const yesterday = new Date(now.getTime() - 86_400_000);

function move(
  id: string,
  from: string | null,
  to: string,
  amount: number,
  at: Date,
): BudgetMove {
  const ref = (name: string) => ({ id: name, name, emoji: null });
  return {
    id,
    change_id: `c-${id}`,
    kind: from ? "move" : "assign",
    month: "2026-12",
    from_category: from ? ref(from) : null,
    to_category: ref(to),
    amount,
    created_at: at.toISOString(),
  };
}

let kinds: string[] = [];

beforeEach(async () => {
  queryClient.clear();
  kinds = [];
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
    api.get("/plans/{plan_id}", ({ response }) =>
      response(200).json({
        id: PLAN_ID,
        name: "My plan",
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
    api.get("/plans/{plan_id}/budget/moves", ({ query, response }) => {
      const kind = query.get("kind") ?? "all";
      kinds.push(kind);
      const all = [
        move("1", "Fitness", "Eating out", 4_200_000, now),
        move("2", null, "Groceries", 45_000_000, now),
        move("3", null, "Rent", 250_000_000, yesterday),
      ];
      return response(200).json({
        moves:
          kind === "moved"
            ? all.filter((m) => m.from_category)
            : kind === "assigned"
              ? []
              : all,
        next_cursor: null,
      });
    }),
  );
});

afterEach(() => settleQueries(queryClient));

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RecentMovesScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

test("lists moves under their day, as the design reads them", async () => {
  await show();
  expect(await screen.findByText("Moved to Eating out")).toBeTruthy();
  expect(screen.getByText("From Fitness")).toBeTruthy();
  expect(screen.getByText("Assigned to Groceries")).toBeTruthy();
  expect(screen.getByText("Today")).toBeTruthy();
  expect(screen.getByText("Yesterday")).toBeTruthy();
  expect(screen.getByText("₦250,000.00")).toBeTruthy();
});

test("filters to money moved, and says when there's nothing", async () => {
  await show();
  await screen.findByText("Moved to Eating out");
  await fireEvent.press(screen.getByRole("tab", { name: "Moved" }));
  expect(await screen.findByText("From Fitness")).toBeTruthy();
  expect(screen.queryByText("Assigned to Groceries")).toBeNull();
  await fireEvent.press(screen.getByRole("tab", { name: "Assigned" }));
  expect(await screen.findByText("Nothing assigned yet")).toBeTruthy();
  expect(kinds).toEqual(expect.arrayContaining(["all", "moved", "assigned"]));
});
