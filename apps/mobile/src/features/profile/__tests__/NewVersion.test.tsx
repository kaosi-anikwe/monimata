// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The page over the app when its version is too old, and Profile's offer of a
 * newer one. */
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import type { ReactElement } from "react";
import { Linking, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useWaiting, type Waiting } from "@/features/transactions/waiting";
import { apiRequest } from "@/lib/api/client";
import { useUpgradeRequired } from "@/lib/api/upgrade";
import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { appVersion } from "@/lib/config";
import { queryClient } from "@/lib/query/queryClient";
import { ada, createAuthHub } from "@/test/authHub";
import { resetRouter } from "@/test/router";
import {
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
  API_URL,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { UpgradeCover } from "../components/UpgradeCover";
import { ProfileScreen } from "../screens/ProfileScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

const APP_STORE = "https://apps.apple.com/app/id6784310745";

startMswServer();
let openURL: jest.SpyInstance;

beforeEach(() => {
  resetRouter();
  queryClient.clear();
  useUpgradeRequired.setState({ required: false });
  useWaiting.setState({ items: [] });
  openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  jest.replaceProperty(Platform, "OS", "ios");
});
afterEach(async () => {
  await settleQueries(queryClient);
  jest.restoreAllMocks();
});

const show = (what: ReactElement) =>
  render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>{what}</ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );

describe("a version that's too old", () => {
  test("the API's answer brings up the page, which opens the store", async () => {
    server.use(
      http.get(`${API_URL}/plans`, () =>
        HttpResponse.json(
          { detail: "App update required", min_version: "9.0.0" },
          { status: 426 },
        ),
      ),
    );
    await show(<UpgradeCover />);
    expect(screen.queryByText("Time to update MoniMata")).toBeNull();

    await apiRequest("get", "/plans", {}).catch(() => {});
    expect(await screen.findByText("Time to update MoniMata")).toBeTruthy();
    expect(screen.queryByText(/waiting on this phone/)).toBeNull();
    await fireEvent.press(screen.getByTestId("upgrade-get"));
    expect(openURL).toHaveBeenCalledWith(APP_STORE);
  });

  test.each([
    [1, /The transaction waiting on this phone will be sent/],
    [3, /The 3 transactions waiting on this phone will be sent/],
  ])("says what happens to %d waiting", async (count, words) => {
    useUpgradeRequired.setState({ required: true });
    useWaiting.setState({
      items: Array.from({ length: count }, (_, i) => ({
        id: String(i),
      })) as Waiting[],
    });
    await show(<UpgradeCover />);
    expect(await screen.findByText(words)).toBeTruthy();
  });
});

describe("Profile", () => {
  beforeEach(async () => {
    const hub = createAuthHub();
    await saveAccessToken(hub.issueTokens(ada.id).access_token);
    useSession.setState({
      status: "signedIn",
      userId: ada.id,
      planId: PLAN_ID,
    });
    // Nothing else on the page matters here.
    server.use(
      ...hub.handlers,
      http.get(`${API_URL}/*`, () => new HttpResponse(null, { status: 404 })),
    );
  });
  const inStore = (results: { version: string }[]) => {
    const asked = jest.fn();
    server.use(
      http.get("https://itunes.apple.com/lookup", () => {
        asked();
        return HttpResponse.json({ resultCount: results.length, results });
      }),
    );
    return asked;
  };

  test("offers a newer version", async () => {
    inStore([{ version: "99.0.0" }]);
    await show(<ProfileScreen />);
    await fireEvent.press(await screen.findByTestId("profile-new-version"));
    expect(screen.getByText("A new version is on the App Store")).toBeTruthy();
    expect(openURL).toHaveBeenCalledWith(APP_STORE);
  });

  test.each([[[{ version: appVersion }]], [[]]])(
    "offers nothing when the store has %j",
    async (results) => {
      const asked = inStore(results);
      await show(<ProfileScreen />);
      await waitFor(() => expect(asked).toHaveBeenCalled());
      await waitFor(() =>
        expect(queryClient.getQueryData(["new-version", appVersion])).toBe(
          false,
        ),
      );
      expect(screen.queryByTestId("profile-new-version")).toBeNull();
    },
  );
});
