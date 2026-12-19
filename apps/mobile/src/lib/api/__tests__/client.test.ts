import type { BankAccount, BudgetResponse } from "@monimata/shared-types";
import { HttpResponse } from "msw";

import { ada, createAuthHub, type AuthHub } from "@/test/authHub";
import { launchApp, wipePhone, type App } from "@/test/phone";
import { api, budgetFor, server, startMswServer } from "@/test/server";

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
    api.get("/budget", ({ request, query, response }) =>
      hub.userFor(request)
        ? response(200).json(budgetFor(query.get("month") ?? "2026-12"))
        : response.untyped(hub.notAuthenticated()),
    ),
  );
});

const december = { params: { query: { month: "2026-12" } } };

describe("apiQuery", () => {
  it("keys a query by its path and every parameter", () => {
    const { apiQuery } = app.client;
    expect(apiQuery("/budget", december).queryKey).toEqual([
      "get",
      "/budget",
      december,
    ]);
    expect(apiQuery("/accounts").queryKey).toEqual(["get", "/accounts", null]);
  });

  it("fetches the route's data, sending its parameters", async () => {
    const { apiQuery } = app.client;
    const budget = await app.queryClient.fetchQuery(
      apiQuery("/budget", { params: { query: { month: "2026-11" } } }),
    );
    expect(budget).toEqual(budgetFor("2026-11"));
  });

  it("apiKey matches every query on a route", async () => {
    const { apiKey, apiQuery } = app.client;
    server.use(api.get("/accounts", ({ response }) => response(200).json([])));
    const november = { params: { query: { month: "2026-11" } } };
    await Promise.all([
      app.queryClient.fetchQuery(apiQuery("/budget", december)),
      app.queryClient.fetchQuery(apiQuery("/budget", november)),
      app.queryClient.fetchQuery(apiQuery("/accounts")),
    ]);
    await app.queryClient.invalidateQueries({
      queryKey: apiKey("/budget"),
      refetchType: "none",
    });
    const invalidated = (key: readonly unknown[]) =>
      app.queryClient.getQueryState(key)?.isInvalidated;
    expect(invalidated(apiQuery("/budget", december).queryKey)).toBe(true);
    expect(invalidated(apiQuery("/budget", november).queryKey)).toBe(true);
    expect(invalidated(apiQuery("/accounts").queryKey)).toBe(false);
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
          quiet_hours_start: "22:00",
          quiet_hours_end: "07:00",
          fatigue_limit: 3,
          language: "en",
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
      api.get("/accounts", ({ response }) =>
        response.untyped(
          HttpResponse.json({ detail: "Plan not found" }, { status: 404 }),
        ),
      ),
    );
    await expect(
      app.client.apiRequest("get", "/accounts"),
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
        app.client.apiRequest("get", "/budget", {
          params: { query: { month } },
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
    const budget: Promise<BudgetResponse> = apiRequest("get", "/budget");
    const accounts: BankAccount[] | undefined = app.queryClient.getQueryData(
      apiQuery("/accounts").queryKey,
    );
    // @ts-expect-error: the budget isn't a list
    const notAList: Promise<unknown[]> = apiRequest("get", "/budget", december);
    // @ts-expect-error: /budget can't be POSTed to
    void apiRequest("post", "/budget");
    // @ts-expect-error: the group id is required
    void apiRequest("patch", "/category-groups/{group_id}", {
      body: { name: "Bills" },
    });
    // @ts-expect-error: month is a string
    void apiQuery("/budget", { params: { query: { month: 12 } } });
    return [budget, accounts, notAList];
  };
  expect(checks).toBeInstanceOf(Function);
});
