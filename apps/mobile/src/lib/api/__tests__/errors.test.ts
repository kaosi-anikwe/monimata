// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ApiError, errorMessage, isApiError } from "../errors";

describe("ApiError.fromResponse", () => {
  it.each([
    [400, "validation"],
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "notFound"],
    [409, "conflict"],
    [422, "validation"],
    [426, "upgradeRequired"],
    [429, "rateLimited"],
    [500, "server"],
    [503, "server"],
    [418, "http"],
  ])("maps %i to %s", (status, kind) => {
    const error = ApiError.fromResponse(status, undefined);
    expect(error).toMatchObject({ kind, status, detail: null });
  });

  it("shows the server's message when it sends one", () => {
    const error = ApiError.fromResponse(404, { detail: "Account not found" });
    expect(error.message).toBe("Account not found");
    expect(error.detail).toBe("Account not found");
  });

  it("falls back to a plain-language message", () => {
    expect(ApiError.fromResponse(503, null).message).toBe(
      "Something went wrong on our side. Try again in a moment.",
    );
  });

  it("reads FastAPI validation errors into field errors", () => {
    const error = ApiError.fromResponse(422, {
      detail: [
        {
          loc: ["body", "password"],
          msg: "Value error, Password must be at least 8 characters",
          type: "value_error",
        },
        { loc: ["query", "month"], msg: "Invalid month", type: "value_error" },
      ],
    });
    expect(error.kind).toBe("validation");
    expect(error.fieldErrors).toEqual([
      {
        field: "password",
        message: "Password must be at least 8 characters",
      },
      { field: "month", message: "Invalid month" },
    ]);
    expect(error.message).toBe("Password must be at least 8 characters");
  });
});

describe("ApiError.network", () => {
  it("tells offline, unreachable and timed out apart", () => {
    expect(ApiError.network({ online: false, timedOut: false }).kind).toBe(
      "offline",
    );
    expect(ApiError.network({ online: true, timedOut: false }).kind).toBe(
      "unreachable",
    );
    expect(ApiError.network({ online: true, timedOut: true }).kind).toBe(
      "timeout",
    );
  });

  it("keeps the underlying error as the cause", () => {
    const cause = new TypeError("Network request failed");
    expect(
      ApiError.network({ online: true, timedOut: false, cause }).cause,
    ).toBe(cause);
  });
});

describe("errorMessage", () => {
  it("gives an ApiError's message, and a generic one otherwise", () => {
    expect(errorMessage(new ApiError("offline"))).toBe(
      "You're offline. Connect to the internet and try again.",
    );
    expect(errorMessage(new Error("undefined is not a function"))).toBe(
      "Something went wrong. Try again.",
    );
    expect(isApiError(new Error("x"))).toBe(false);
  });
});
