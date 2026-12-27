// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Tells us when the app crashes, through Sentry. On in release builds that
 * have `EXPO_PUBLIC_SENTRY_DSN`. Imported first in index.js, so that it's on
 * before anything else can fail.
 *
 * `crashReport` decides what a report says. A crash in native code doesn't go
 * through it, so what the phone would add to one is turned off here: what the
 * user did before it, who they are, and pictures of the screen.
 */
import * as Sentry from "@sentry/react-native";
import * as Updates from "expo-updates";

import { sentryDsn } from "../config";
import { crashReport } from "./report";

export function startCrashReports(dsn = sentryDsn): void {
  Sentry.init({
    dsn,
    environment: Updates.channel || "development",
    beforeSend: crashReport,
    // Nothing of what came before a crash: taps, pages and requests.
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    enableAutoBreadcrumbTracking: false,
    enableNetworkBreadcrumbs: false,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    // Crashes only: no visits counted, no timings.
    enableAutoSessionTracking: false,
    enableAutoPerformanceTracing: false,
    enableCaptureFailedRequests: false,
  });
}

if (!__DEV__ && sentryDsn) startCrashReports();
