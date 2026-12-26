// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Every failed request, to the API or the auth hub, becomes an `ApiError`, so
 * screens handle one shape: a `kind` to branch on and a message to show.
 */

export type ApiErrorKind =
  /** The phone has no connection. Changes fail at once (ADR 0001). */
  | "offline"
  /** Online, but the server didn't answer. */
  | "unreachable"
  | "timeout"
  /** 401: wrong credentials, or the session has ended. */
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "conflict"
  /** 400 or 422: the request was rejected; see `fieldErrors`. */
  | "validation"
  | "rateLimited"
  /** 426: this app version is below the API's minimum. */
  | "upgradeRequired"
  /** 402: no active trial or subscription. */
  | "subscriptionRequired"
  | "server"
  | "http";

export type FieldError = { field: string; message: string };

type ApiErrorOptions = {
  status?: number | null;
  detail?: string | null;
  fieldErrors?: FieldError[];
  cause?: unknown;
};

export class ApiError extends Error {
  name = "ApiError";
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  /** The server's own message (FastAPI `detail`), when it sent a string. */
  readonly detail: string | null;
  readonly fieldErrors: FieldError[];

  constructor(kind: ApiErrorKind, options: ApiErrorOptions = {}) {
    super(options.detail ?? defaultMessages[kind], { cause: options.cause });
    this.kind = kind;
    this.status = options.status ?? null;
    this.detail = options.detail ?? null;
    this.fieldErrors = options.fieldErrors ?? [];
  }

  /** From a non-2xx response and its parsed body (FastAPI `{ detail }`). */
  static fromResponse(status: number, body: unknown): ApiError {
    const detail = (body as { detail?: unknown } | null | undefined)?.detail;
    const fieldErrors = Array.isArray(detail) ? toFieldErrors(detail) : [];
    const kind = kindForStatus(status);
    return new ApiError(kind, {
      status,
      // A 402's detail is a code ("subscription_required"), not a message.
      detail:
        kind === "subscriptionRequired"
          ? null
          : typeof detail === "string"
            ? detail
            : (fieldErrors[0]?.message ?? null),
      fieldErrors,
    });
  }

  /** From a request that never got a response. */
  static network({
    online,
    timedOut,
    cause,
  }: {
    online: boolean;
    timedOut: boolean;
    cause?: unknown;
  }): ApiError {
    const kind = timedOut ? "timeout" : online ? "unreachable" : "offline";
    return new ApiError(kind, { cause });
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Plain-language text for a screen to show for any thrown error. */
export function errorMessage(error: unknown): string {
  if (isApiError(error)) return error.message;
  return defaultMessages.http;
}

const defaultMessages: Record<ApiErrorKind, string> = {
  offline: "You're offline. Connect to the internet and try again.",
  unreachable: "Can't reach MoniMata right now. Try again in a moment.",
  timeout: "MoniMata took too long to respond. Try again.",
  unauthorized: "Your session has ended. Sign in again.",
  forbidden: "You don't have access to this.",
  notFound: "We couldn't find that. It may have been deleted.",
  conflict: "This was changed somewhere else. Refresh and try again.",
  validation: "Check the details and try again.",
  rateLimited: "Too many attempts. Wait a minute and try again.",
  upgradeRequired: "Update MoniMata to keep using it.",
  subscriptionRequired: "This plan's subscription has ended.",
  server: "Something went wrong on our side. Try again in a moment.",
  http: "Something went wrong. Try again.",
};

function kindForStatus(status: number): ApiErrorKind {
  if (status === 400 || status === 422) return "validation";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status === 409) return "conflict";
  if (status === 402) return "subscriptionRequired";
  if (status === 426) return "upgradeRequired";
  if (status === 429) return "rateLimited";
  if (status >= 500) return "server";
  return "http";
}

/** FastAPI validation errors: `[{ loc: ["body", "email"], msg }]`. */
function toFieldErrors(items: unknown[]): FieldError[] {
  return items.flatMap((item) => {
    const { loc, msg } = (item ?? {}) as { loc?: unknown; msg?: unknown };
    if (typeof msg !== "string") return [];
    const field = Array.isArray(loc) ? String(loc[loc.length - 1] ?? "") : "";
    // Pydantic prefixes messages from custom validators with "Value error, ".
    return [{ field, message: msg.replace(/^Value error, /, "") }];
  });
}
