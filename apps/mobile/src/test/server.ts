// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * MSW for data-layer tests. API handlers are typed from the generated schema
 * (`api.get("/plans/{plan_id}/budget", …)`); the auth hub is the fake in authHub.ts.
 */
import type { BudgetResponse, paths } from "@monimata/shared-types";
import { waitFor } from "@testing-library/react-native";
import { setupServer } from "msw/node";
import { createOpenApiHttp } from "openapi-msw";

/** The URLs jest.setup.js gives the app. */
export const API_URL = "http://api.test";
export const AUTH_URL = "http://auth.test";

export const api = createOpenApiHttp<paths>({ baseUrl: API_URL });

/** The plan the tests work in, and the path parameters that name it. */
export const PLAN_ID = "plan-1";
export const inPlan = { path: { plan_id: PLAN_ID } };

/** The user has one plan, unless a test says otherwise. */
export const server = setupServer(
  api.post("/counts/onboarding", ({ response }) => response(204).empty()),
  api.get("/plans", ({ response }) =>
    response(200).json([
      {
        id: PLAN_ID,
        name: "My plan",
        currency: "NGN",
        role: "owner",
        member_count: 1,
        owner_name: "Ada Obi",
        is_locked: false,
        created_at: "2026-01-01T09:00:00Z",
      },
    ]),
  ),
);

/** Serves this test file's requests. A request with no handler fails. */
export function startMswServer(): void {
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}

export function budgetFor(month: string, tbb = 1_250_000): BudgetResponse {
  return {
    month,
    tbb,
    groups: [
      {
        id: "group-bills",
        name: "Bills",
        sort_order: 0,
        is_hidden: false,
        available: 0,
        categories: [
          {
            id: "category-rent",
            name: "Rent",
            emoji: "🏠",
            sort_order: 0,
            is_hidden: false,
            carried_over: 0,
            assigned: 500_000,
            activity: -500_000,
            available: 0,
            required_this_month: null,
            progress: { spent: 500_000, available: 0, needed: 0, overspent: 0 },
            target_amount: null,
            target_frequency: null,
            target_behavior: null,
            target_date: null,
          },
        ],
      },
    ],
  };
}

/**
 * Waits until no query or change is in flight, so a screen's last refresh
 * lands inside the test rather than after it (an act() warning).
 */
export async function settleQueries(client: {
  isFetching: () => number;
  isMutating: () => number;
}): Promise<void> {
  await waitFor(() => {
    if (client.isFetching() + client.isMutating() > 0) {
      throw new Error("Still fetching");
    }
  });
}
