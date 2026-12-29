// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Typed access to the MoniMata API, generated from its OpenAPI schema into
 * `@monimata/shared-types`.
 *
 * - `apiQuery(path, init)` gives React Query options whose key is
 *   `["get", path, init]`, so every parameter a screen passes is in the key.
 *   Features build their queries on it in `features/<x>/api/`.
 * - `apiRequest(method, path, init)` for changes (as a `mutationFn`) and
 *   one-off reads.
 * - `apiKey(path)` is the key prefix of every query on a route, for
 *   `invalidateQueries`.
 *
 * Failures throw an `ApiError`.
 */
import type { paths } from "@monimata/shared-types";
import { onlineManager, queryOptions } from "@tanstack/react-query";
import createClient, {
  type FetchResponse,
  type MaybeOptionalInit,
} from "openapi-fetch";
import type {
  HttpMethod,
  MediaType,
  PathsWithMethod,
  RequiredKeysOf,
} from "openapi-typescript-helpers";

import { apiUrl, requireUrl } from "../config";
import { getAccessToken } from "../auth/tokens";
import { refreshAccessToken } from "../auth/refresh";
import { ApiError } from "./errors";
import { createAuthFetch } from "./fetch";
import { markSubscriptionRequired } from "./subscription";
import { markUpgradeRequired } from "./upgrade";

const authOptions = {
  getAccessToken,
  refreshAccessToken,
  isOnline: () => onlineManager.isOnline(),
  onUpgradeRequired: markUpgradeRequired,
  onSubscriptionRequired: markSubscriptionRequired,
};

/** Sends the stored access token and refreshes it on a 401. */
export const authFetch = createAuthFetch(authOptions);

/**
 * The same for what can take longer: sending a file on a slow connection, or
 * deleting the account, which erases every plan before it answers.
 */
export const patientFetch = createAuthFetch({
  ...authOptions,
  timeoutMs: 120_000,
});

/**
 * For a change made while the app isn't on screen. Android tells an app in the
 * background that it's offline, so this one always tries.
 */
export const backgroundFetch = createAuthFetch({
  ...authOptions,
  isOnline: () => true,
});

/** For what's anonymous: it never says who's signed in. */
export const anonymousFetch = createAuthFetch({
  ...authOptions,
  getAccessToken: () => Promise.resolve(null),
});

const client = createClient<paths>({ baseUrl: apiUrl ?? "", fetch: authFetch });

export type ApiPath<M extends HttpMethod> = PathsWithMethod<paths, M>;

type Operation<M extends HttpMethod, P extends ApiPath<M>> = paths[P] extends {
  [K in M]: infer O extends Record<string, unknown>;
}
  ? O
  : never;

export type ApiInit<
  M extends HttpMethod,
  P extends ApiPath<M>,
> = MaybeOptionalInit<paths[P], M & keyof paths[P]>;

export type ApiData<
  M extends HttpMethod,
  P extends ApiPath<M>,
  I = ApiInit<M, P>,
> = Required<FetchResponse<Operation<M, P>, I, MediaType>>["data"];

/** `init` is optional when the route has no required parameters or body. */
type InitArg<I> = RequiredKeysOf<I> extends never ? [init?: I] : [init: I];

type UntypedRequest = (
  method: string,
  path: string,
  init?: unknown,
) => Promise<{ data?: unknown; error?: unknown; response: Response }>;

export async function apiRequest<
  M extends HttpMethod,
  P extends ApiPath<M>,
  I extends ApiInit<M, P>,
>(method: M, path: P, ...[init]: InitArg<I>): Promise<ApiData<M, P, I>> {
  requireUrl(apiUrl, "EXPO_PUBLIC_API_URL");
  // The signature above is the typed contract; openapi-fetch's own generics
  // can't follow a generic path through, so the call itself is untyped.
  const request = client.request as unknown as UntypedRequest;
  const { data, error, response } = await request(method, path, init);
  if (!response.ok) throw ApiError.fromResponse(response.status, error);
  return data as ApiData<M, P, I>;
}

export function apiQuery<P extends ApiPath<"get">, I extends ApiInit<"get", P>>(
  path: P,
  ...[init]: InitArg<I>
) {
  return queryOptions({
    queryKey: ["get", path, init ?? null] as const,
    queryFn: ({ signal }) => {
      const send = apiRequest as unknown as (
        method: "get",
        path: P,
        init: unknown,
      ) => Promise<ApiData<"get", P, I>>;
      return send("get", path, { ...init, signal });
    },
  });
}

/** Matches every cached query on `path`, whatever its parameters. */
export function apiKey<P extends ApiPath<"get">>(path: P) {
  return ["get", path] as const;
}
