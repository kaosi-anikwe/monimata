// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, BudgetResponse } from "@monimata/shared-types";
import { HttpResponse } from "msw";

import { ada, createAuthHub, type AuthHub } from "@/test/authHub";
import { launchApp, wipePhone, type App } from "@/test/phone";
import { api, budgetFor, inPlan, server, startMswServer } from "@/test/server";

startMswServer();

let hub: AuthHub;
let app: App;

beforeEach(async () => {
  wipePhone();
  hub = createAuthHub();
  app = launchApp();
  await app.tokens.saveTokens(hub.issueTokens(ada.id));
  server.use(
    ...hub.handlers,
    api.get("/plans/{plan_id}/budget", ({ request, query, response }) =>
      hub.userFor(request)
        ? response(200).json(budgetFor(query.get("month") ?? "2026-12"))
        : response.untyped(hub.notAuthenticated()),
    ),
  );
});

const december = { params: { ...inPlan, query: { month: "2026-12" } } };
const accounts = { params: inPlan };

describe("apiQuery", () => {
  it("keys a query by its path and every parameter", () => {
    const { apiQuery } = app.client;
    expect(apiQuery("/plans/{plan_id}/budget", december).queryKey).toEqual([
      "get",
      "/plans/{plan_id}/budget",
      december,
    ]);
    expect(apiQuery("/plans/{plan_id}/accounts", accounts).queryKey).toEqual([
      "get",
      "/plans/{plan_id}/accounts",
      accounts,
    ]);
  });

  it("keeps each plan's data under its own key", () => {
    const { apiQuery } = app.client;
    const other = { params: { path: { plan_id: "plan-2" } } };
    expect(apiQuery("/plans/{plan_id}/accounts", other).queryKey).not.toEqual(
      apiQuery("/plans/{plan_id}/accounts", accounts).queryKey,
    );
  });

  it("fetches the route's data, sending its parameters", async () => {
    const { apiQuery } = app.client;
    const budget = await app.queryClient.fetchQuery(
      apiQuery("/plans/{plan_id}/budget", {
        params: { ...inPlan, query: { month: "2026-11" } },
      }),
    );
    expect(budget).toEqual(budgetFor("2026-11"));
  });

  it("apiKey matches every query on a route", async () => {
    const { apiKey, apiQuery } = app.client;
    server.use(
      api.get("/plans/{plan_id}/accounts", ({ response }) =>
        response(200).json([]),
      ),
    );
    const november = { params: { ...inPlan, query: { month: "2026-11" } } };
    await Promise.all([
      app.queryClient.fetchQuery(apiQuery("/plans/{plan_id}/budget", december)),
      app.queryClient.fetchQuery(apiQuery("/plans/{plan_id}/budget", november)),
      app.queryClient.fetchQuery(
        apiQuery("/plans/{plan_id}/accounts", accounts),
      ),
    ]);
    await app.queryClient.invalidateQueries({
      queryKey: apiKey("/plans/{plan_id}/budget"),
      refetchType: "none",
    });
    const invalidated = (key: readonly unknown[]) =>
      app.queryClient.getQueryState(key)?.isInvalidated;
    expect(
      invalidated(apiQuery("/plans/{plan_id}/budget", december).queryKey),
    ).toBe(true);
    expect(
      invalidated(apiQuery("/plans/{plan_id}/budget", november).queryKey),
    ).toBe(true);
    expect(
      invalidated(apiQuery("/plans/{plan_id}/accounts", accounts).queryKey),
    ).toBe(false);
  });
});

describe("apiRequest", () => {
  it("sends a change with its body", async () => {
    let received: unknown;
    server.use(
      api.patch("/nudges/settings", async ({ request, response }) => {
        received = await request.json();
        return response(200).json({
          enabled: false,
          updates_push: true,
          transactions_push: true,
          quiet_hours_start: "22:00",
          quiet_hours_end: "07:00",
          fatigue_limit: 3,
          language: "pidgin",
        });
      }),
    );
    const settings = await app.client.apiRequest("patch", "/nudges/settings", {
      body: { enabled: false },
    });
    expect(received).toEqual({ enabled: false });
    expect(settings.enabled).toBe(false);
  });

  it("throws an ApiError carrying the server's message", async () => {
    server.use(
      api.get("/plans/{plan_id}/accounts", ({ response }) =>
        response.untyped(
          HttpResponse.json({ detail: "Plan not found" }, { status: 404 }),
        ),
      ),
    );
    await expect(
      app.client.apiRequest("get", "/plans/{plan_id}/accounts", accounts),
    ).rejects.toMatchObject({
      name: "ApiError",
      kind: "notFound",
      message: "Plan not found",
    });
  });

  it("refreshes an expired token once for requests sent together", async () => {
    hub.expireAccessToken(ada.id);
    const budgets = await Promise.all(
      ["2026-10", "2026-11", "2026-12"].map((month) =>
        app.client.apiRequest("get", "/plans/{plan_id}/budget", {
          params: { ...inPlan, query: { month } },
        }),
      ),
    );
    expect(budgets.map((budget) => budget.month)).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(hub.calls.refresh).toBe(1);
    expect(await app.tokens.getRefreshToken()).toBe(
      hub.tokensOf(ada.id)?.refresh_token,
    );
  });
});

it("is typed from the API schema", () => {
  const { apiQuery, apiRequest } = app.client;
  // Never run: `npm run typecheck` fails if these stop holding.
  const checks = () => {
    const budget: Promise<BudgetResponse> = apiRequest(
      "get",
      "/plans/{plan_id}/budget",
      accounts,
    );
    const list: Account[] | undefined = app.queryClient.getQueryData(
      apiQuery("/plans/{plan_id}/accounts", accounts).queryKey,
    );
    // @ts-expect-error: the budget isn't a list
    const notAList: Promise<unknown[]> = apiRequest(
      "get",
      "/plans/{plan_id}/budget",
      december,
    );
    // @ts-expect-error: the budget can't be POSTed to
    void apiRequest("post", "/plans/{plan_id}/budget", accounts);
    // @ts-expect-error: the plan is required
    void apiRequest("get", "/plans/{plan_id}/accounts");
    void apiRequest("patch", "/plans/{plan_id}/category-groups/{group_id}", {
      // @ts-expect-error: the group id is required
      params: inPlan,
      body: { name: "Bills" },
    });
    void apiQuery("/plans/{plan_id}/budget", {
      // @ts-expect-error: month is a string
      params: { ...inPlan, query: { month: 12 } },
    });
    return [budget, list, notAList];
  };
  expect(checks).toBeInstanceOf(Function);
});
