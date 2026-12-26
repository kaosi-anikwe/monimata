// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { delay, http, HttpResponse } from "msw";

import { API_URL, server, startMswServer } from "@/test/server";

import { appPlatform, appVersion } from "../../config";
import { createAuthFetch, type AuthFetchOptions } from "../fetch";

startMswServer();

const URL = `${API_URL}/things`;

function setup(overrides: Partial<AuthFetchOptions> = {}) {
  const options = {
    getAccessToken: jest.fn(async () => "old-token"),
    refreshAccessToken: jest.fn(async () => "new-token"),
    isOnline: jest.fn(() => true),
    onUpgradeRequired: jest.fn(),
    ...overrides,
  };
  return { options, authFetch: createAuthFetch(options) };
}

/** Answers 200 to the new token and 401 to anything else. */
function acceptOnly(token: string, seen: string[] = []) {
  return http.all(URL, async ({ request }) => {
    seen.push(
      `${request.headers.get("Authorization")} ${await request.text()}`,
    );
    return request.headers.get("Authorization") === `Bearer ${token}`
      ? HttpResponse.json({ ok: true })
      : HttpResponse.json({ detail: "Token expired" }, { status: 401 });
  });
}

it("sends the app version, platform and access token", async () => {
  let headers: Headers | undefined;
  server.use(
    http.get(URL, ({ request }) => {
      headers = request.headers;
      return HttpResponse.json({});
    }),
  );
  const { authFetch } = setup();
  await authFetch(new Request(URL));
  expect(headers?.get("X-App-Version")).toBe(appVersion);
  expect(headers?.get("X-App-Platform")).toBe(appPlatform);
  expect(headers?.get("Authorization")).toBe("Bearer old-token");
});

it("on a 401, refreshes the token and sends the request again, body included", async () => {
  const seen: string[] = [];
  server.use(acceptOnly("new-token", seen));
  const { authFetch, options } = setup();
  const response = await authFetch(
    new Request(URL, { method: "POST", body: '{"name":"Rent"}' }),
  );
  expect(response.status).toBe(200);
  expect(options.refreshAccessToken).toHaveBeenCalledTimes(1);
  expect(seen).toEqual([
    'Bearer old-token {"name":"Rent"}',
    'Bearer new-token {"name":"Rent"}',
  ]);
});

it("retries with a token another request refreshed meanwhile, without refreshing again", async () => {
  server.use(acceptOnly("new-token"));
  const tokens = ["old-token", "new-token"];
  const { authFetch, options } = setup({
    getAccessToken: jest.fn(async () => tokens.shift() ?? "new-token"),
  });
  expect((await authFetch(new Request(URL))).status).toBe(200);
  expect(options.refreshAccessToken).not.toHaveBeenCalled();
});

it("returns the 401 when the session has ended", async () => {
  server.use(acceptOnly("never"));
  const { authFetch } = setup({ refreshAccessToken: async () => null });
  const response = await authFetch(new Request(URL));
  expect(response.status).toBe(401);
});

it("without a token, returns a 401 as the answer and doesn't refresh", async () => {
  server.use(acceptOnly("never"));
  const { authFetch, options } = setup({ getAccessToken: async () => null });
  const response = await authFetch(new Request(URL, { method: "POST" }));
  expect(response.status).toBe(401);
  expect(options.refreshAccessToken).not.toHaveBeenCalled();
});

it("fails a change at once when offline, without sending it", async () => {
  const sent = jest.fn();
  server.use(http.all(URL, sent));
  const { authFetch } = setup({ isOnline: () => false });
  for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
    await expect(
      authFetch(new Request(URL, { method, body: "{}" })),
    ).rejects.toMatchObject({ kind: "offline" });
  }
  expect(sent).not.toHaveBeenCalled();
});

it("still sends a read while offline, for React Query to manage", async () => {
  server.use(http.get(URL, () => HttpResponse.json({ cached: false })));
  const { authFetch } = setup({ isOnline: () => false });
  expect((await authFetch(new Request(URL))).status).toBe(200);
});

it("turns a request with no response into an ApiError", async () => {
  server.use(http.get(URL, () => HttpResponse.error()));
  await expect(setup().authFetch(new Request(URL))).rejects.toMatchObject({
    kind: "unreachable",
  });
  await expect(
    setup({ isOnline: () => false }).authFetch(new Request(URL)),
  ).rejects.toMatchObject({ kind: "offline" });
});

it("gives up after the timeout", async () => {
  server.use(
    http.get(URL, async () => {
      await delay("infinite");
      return HttpResponse.json({});
    }),
  );
  const { authFetch } = setup({ timeoutMs: 50 });
  await expect(authFetch(new Request(URL))).rejects.toMatchObject({
    kind: "timeout",
  });
});

it("lets a cancelled request reject as cancelled, not as an ApiError", async () => {
  server.use(
    http.get(URL, async () => {
      await delay("infinite");
      return HttpResponse.json({});
    }),
  );
  const controller = new AbortController();
  const pending = setup().authFetch(
    new Request(URL, { signal: controller.signal }),
  );
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
});

it("reports a 426 as an app update being required", async () => {
  server.use(
    http.get(URL, () =>
      HttpResponse.json({ detail: "Update the app" }, { status: 426 }),
    ),
  );
  const { authFetch, options } = setup();
  expect((await authFetch(new Request(URL))).status).toBe(426);
  expect(options.onUpgradeRequired).toHaveBeenCalledTimes(1);
});
