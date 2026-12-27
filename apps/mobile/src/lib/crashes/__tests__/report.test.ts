// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** A crash report says what broke, and nothing about the user. */
import type { ErrorEvent } from "@sentry/react-native";

import { ApiError } from "../../api/errors";
import { crashReport } from "../report";

jest.mock("@sentry/react-native", () => ({}));

const crash = (type: string, value: string): ErrorEvent => ({
  type: undefined,
  event_id: "1",
  release: "ng.monimata@0.9.0+20",
  environment: "production",
  user: { id: "user-ada", email: "ada@example.com", ip_address: "1.2.3.4" },
  extra: { amount: "₦2,500.00" },
  tags: { plan: "Ada's plan" },
  message: "Ada paid Chidi",
  request: { url: "monimata-mobile://transaction/tx-secret" },
  breadcrumbs: [{ message: "Ada paid Chidi" }],
  contexts: {
    device: {
      model: "SM-S901E",
      name: "Ada's phone",
      timezone: "Africa/Lagos",
    },
    os: { name: "Android", version: "16" },
    culture: { locale: "en_NG" },
    state: { state: { type: "x", value: { name: "Ada" } } },
  },
  exception: {
    values: [
      {
        type,
        value,
        mechanism: { type: "onerror", handled: false, data: { who: "Ada" } },
        stacktrace: {
          frames: [
            {
              filename: "app:///index.android.bundle",
              function: "save",
              lineno: 1,
              colno: 4021,
              vars: { payee: "Chidi" },
            },
          ],
        },
      },
    ],
  },
});

const words = (type: string, value: string) =>
  crashReport(crash(type, value), {})?.exception?.values?.[0]?.value;

test("keeps where it broke, the version and the phone's model", () => {
  const report = crashReport(crash("TypeError", "x is not a function"), {});
  expect(report).toMatchObject({
    release: "ng.monimata@0.9.0+20",
    contexts: {
      device: { model: "SM-S901E" },
      os: { name: "Android", version: "16" },
    },
    exception: {
      values: [
        {
          type: "TypeError",
          value: "x is not a function",
          stacktrace: {
            frames: [
              {
                filename: "app:///index.android.bundle",
                function: "save",
                colno: 4021,
              },
            ],
          },
        },
      ],
    },
  });
});

test("nothing of the user's is in it", () => {
  const report = JSON.stringify(
    crashReport(crash("Error", "Can't open Ada Statement 0123456789.pdf"), {}),
  );
  expect(report).not.toMatch(
    /Ada|ada@|Chidi|2,500|secret|1\.2\.3\.4|0123456789|Lagos|en_NG/,
  );
});

test.each([
  [
    "TypeError",
    "Cannot read property 'amount' of undefined",
    "Cannot read property 'amount' of undefined",
  ],
  [
    "TypeError",
    "Cannot read property '0f8a-Chidi Obi' of undefined",
    "Cannot read property '…' of undefined",
  ],
  [
    "RangeError",
    "Invalid count 2500 for ada@example.com",
    "Invalid count # for …",
  ],
  ["SyntaxError", '"Chidi 2500" is not valid JSON', "(left out)"],
  ["Error", "Couldn't read Statement.pdf", "(left out)"],
  [
    "Error",
    "Minified React error #130; visit https://react.dev for Ada",
    "Minified React error #130",
  ],
])("%s: %s", (type, value, sent) => {
  expect(words(type, value)).toBe(sent);
});

test("an error's code is kept, when it is one", () => {
  const code = (value: string) =>
    crashReport(crash("Error", "x"), {
      originalException: Object.assign(new Error("x"), { code: value }),
    })?.tags;
  expect(code("ERR_FILE_NOT_READABLE")).toEqual({
    code: "ERR_FILE_NOT_READABLE",
  });
  expect(code("Ada's file")).toBeUndefined();
});

test("a request that failed isn't reported", () => {
  expect(
    crashReport(crash("ApiError", "You're offline."), {
      originalException: new ApiError("offline"),
    }),
  ).toBeNull();
});
