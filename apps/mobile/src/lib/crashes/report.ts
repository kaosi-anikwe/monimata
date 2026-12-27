// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What a crash report may say. MoniMata holds people's money, so a report is
 * made of only what's listed here, and anything new Sentry collects stays out
 * until it's added.
 */
import type { ErrorEvent } from "@sentry/react-native";

import { isApiError } from "../api/errors";

/** Errors the JavaScript engine words itself, from names in our code. */
const WORDED_BY_ENGINE = new Set(["TypeError", "ReferenceError", "RangeError"]);

/** React's own errors, which a release build only numbers. */
const REACT_ERROR = /^Minified React error #\d+/;

/** Which parts of what's known about the phone and the app may be sent. */
const CONTEXTS = {
  app: ["app_version", "app_build", "app_identifier", "in_foreground"],
  device: ["manufacturer", "brand", "model", "arch", "simulator"],
  os: ["name", "version", "build"],
  react_native_context: [
    "hermes_version",
    "react_native_version",
    "expo",
    "js_engine",
  ],
  // Which update sent over the air it was running.
  ota_updates: [
    "is_enabled",
    "is_embedded_launch",
    "is_emergency_launch",
    "update_id",
    "channel",
    "runtime_version",
  ],
} as const;

/**
 * The words of an error, when they can't hold anything of the user's. Others
 * can: a file's name, or the text that wasn't valid JSON. Numbers and quoted
 * text go even from the safe ones, for a key can be one.
 */
function wordsOf(type: string | undefined, value: string | undefined) {
  if (!value) return undefined;
  const react = REACT_ERROR.exec(value);
  if (react) return react[0];
  if (!type || !WORDED_BY_ENGINE.has(type)) return "(left out)";
  return value
    .replace(/(["'`])(?![A-Za-z_$][\w$]*\1).*?\1/g, "$1…$1")
    .replace(/\S*[@/]\S*/g, "…")
    .replace(/\d+/g, "#");
}

function pick(from: Record<string, unknown>, keys: readonly string[]) {
  return Object.fromEntries(
    keys.filter((key) => key in from).map((key) => [key, from[key]]),
  );
}

/** An error's code ("ERR_FILE_NOT_READABLE") names what went wrong. */
function codeOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]*$/.test(code)
    ? code
    : undefined;
}

/**
 * The report to send, or null for none. A request that failed isn't a crash:
 * the screen says so, and the server reports its own errors.
 */
export function crashReport(
  event: ErrorEvent,
  hint: { originalException?: unknown },
): ErrorEvent | null {
  if (isApiError(hint.originalException)) return null;
  const contexts = Object.fromEntries(
    Object.entries(CONTEXTS).flatMap(([name, keys]) => {
      const known = event.contexts?.[name];
      return known ? [[name, pick(known, keys)]] : [];
    }),
  );
  const code = codeOf(hint.originalException);
  return {
    type: event.type,
    event_id: event.event_id,
    timestamp: event.timestamp,
    level: event.level,
    platform: event.platform,
    release: event.release,
    dist: event.dist,
    environment: event.environment,
    sdk: event.sdk,
    // The IDs that match our code to its source maps.
    debug_meta: event.debug_meta,
    contexts,
    tags: code ? { code } : undefined,
    exception: {
      values: event.exception?.values?.map((error) => ({
        type: error.type,
        value: wordsOf(error.type, error.value),
        mechanism: error.mechanism && {
          type: error.mechanism.type,
          handled: error.mechanism.handled,
        },
        stacktrace: error.stacktrace && {
          frames: error.stacktrace.frames?.map((frame) => ({
            filename: frame.filename,
            abs_path: frame.abs_path,
            function: frame.function,
            module: frame.module,
            lineno: frame.lineno,
            colno: frame.colno,
            in_app: frame.in_app,
            platform: frame.platform,
            debug_id: frame.debug_id,
          })),
        },
      })),
    },
  };
}
