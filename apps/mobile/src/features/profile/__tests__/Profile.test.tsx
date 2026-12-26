// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Profile: what it says about the user, the settings it keeps itself, signing
 * out, changing the name, email and password, and the app lock's cover.
 */
import type { Streak } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";
import type { ReactElement } from "react";
import { Appearance } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { appVersion, legalUrls, licenceUrl, sourceUrl } from "@/lib/config";
import { useAppLock } from "@/lib/lock/appLock";
import { setAppearance } from "@/lib/preferences/appearance";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import {
  ada,
  bayo,
  CHANGE_CODE,
  createAuthHub,
  type AuthHub,
} from "@/test/authHub";
import { phoneUnlock, resetPhoneUnlock } from "@/test/phoneUnlock";
import { resetRouter, router } from "@/test/router";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { streak as streakOf } from "@/test/streak";
import { ThemeProvider } from "@/ui";

import { AppLockCover } from "../components/AppLockCover";
import { AboutScreen } from "../screens/AboutScreen";
import { PersonalDetailsScreen } from "../screens/PersonalDetailsScreen";
import { ProfileScreen } from "../screens/ProfileScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("expo-local-authentication", () =>
  jest
    .requireActual<typeof import("@/test/phoneUnlock")>("@/test/phoneUnlock")
    .phoneUnlockMock(),
);
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));

startMswServer();

let hub: AuthHub;
let streak: Streak;
let ages: (number | null)[];

const NEW_PASSWORD = "Str0ng-pass"; // ggignore

beforeEach(async () => {
  resetRouter();
  resetPhoneUnlock();
  queryClient.clear();
  userStorage(ada.id).clearAll();
  jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => {});
  setAppearance("system");
  hub = createAuthHub();
  streak = streakOf(12);
  ages = [null, 21];
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  useAppLock.setState({
    enabled: false,
    locked: false,
    covered: false,
    asks: false,
  });
  await saveAccessToken(hub.issueTokens(ada.id).access_token);
  server.use(
    ...hub.handlers,
    api.get("/streak", ({ response }) => response(200).json(streak)),
    api.get("/plans/{plan_id}", ({ response }) =>
      response(200).json({
        id: PLAN_ID,
        name: "Ada's plan",
        currency: "NGN",
        role: "owner",
        member_count: 1,
        owner_name: "Ada Obi",
        is_locked: false,
        has_transactions: true,
        created_at: "2026-01-01T09:00:00Z",
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/reports/age-of-money", ({ response }) =>
      response(200).json({
        months: ages.map((days, i) => ({
          month: `2026-1${i + 1}`,
          days,
          change: null,
        })),
        first_month: null,
        payments_left: 0,
      }),
    ),
    api.get("/alerts/forwarding", ({ response }) =>
      response(200).json({ address: "ada@monimata.ng" } as never),
    ),
  );
});

afterEach(() => settleQueries(queryClient));

function show(what: ReactElement) {
  return render(
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView>
        <ThemeProvider>{what}</ThemeProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

const press = async (id: string) =>
  fireEvent.press(await screen.findByTestId(id));
const type = async (id: string, text: string) =>
  fireEvent.changeText(await screen.findByTestId(id), text);

describe("Profile", () => {
  test("says who's signed in and how they're doing", async () => {
    await show(<ProfileScreen />);
    expect(await screen.findByText("Ada Obi")).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(await screen.findByLabelText("Streak, 12 days")).toBeTruthy();
    expect(await screen.findByLabelText("Age of money, 21 days")).toBeTruthy();
  });

  test("a new user has no Streak and no age of money yet", async () => {
    streak = streakOf(0);
    ages = [null, null];
    await show(<ProfileScreen />);
    expect(await screen.findByLabelText("Streak, Not started")).toBeTruthy();
    expect(
      await screen.findByLabelText("Age of money, Not known yet"),
    ).toBeTruthy();
  });

  test("its rows open what they name", async () => {
    await show(<ProfileScreen />);
    expect(await screen.findByText("Ada's plan")).toBeTruthy();
    for (const id of [
      "plan",
      "age",
      "notifications",
      "ai",
      "help",
      "about",
      "details",
      "delete-account",
    ]) {
      await press(`profile-${id}`);
    }
    expect(router.calls.map(([, href]) => href)).toEqual([
      "/plans",
      "/age-of-money",
      "/notification-settings",
      "/ai-settings",
      "/help",
      "/about",
      "/personal-details",
      "/delete-account",
    ]);
  });

  test("picks light or dark", async () => {
    await show(<ProfileScreen />);
    expect(await screen.findByLabelText("Appearance, System")).toBeTruthy();
    await fireEvent.press(screen.getByRole("menuitem", { name: "Dark" }));
    expect(await screen.findByLabelText("Appearance, Dark")).toBeTruthy();
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith("dark");
  });

  test("turns the app lock on once the phone's unlock is given", async () => {
    await show(<ProfileScreen />);
    await fireEvent(
      await screen.findByTestId("profile-app-lock"),
      "onValueChange",
      true,
    );
    await waitFor(() => expect(useAppLock.getState().enabled).toBe(true));
  });

  test("says what to do on a phone with no screen lock", async () => {
    phoneUnlock.screenLock = false;
    await show(<ProfileScreen />);
    await fireEvent(
      await screen.findByTestId("profile-app-lock"),
      "onValueChange",
      true,
    );
    expect(
      await screen.findByText(
        "Set a screen lock in your phone's settings first.",
      ),
    ).toBeTruthy();
    expect(useAppLock.getState().enabled).toBe(false);
  });

  test("signing out asks first, even with nothing to lose", async () => {
    await show(<ProfileScreen />);
    await press("profile-sign-out");
    expect(await screen.findByText("Sign out?")).toBeTruthy();
    expect(useSession.getState().status).toBe("signedIn");
    await press("sign-out-confirm");
    await waitFor(() => expect(useSession.getState().status).toBe("signedOut"));
  });
});

describe("Personal details", () => {
  test("changes the name", async () => {
    await show(<PersonalDetailsScreen />);
    await press("details-name");
    await type("name-first", " Adaeze ");
    await press("name-save");
    expect(await screen.findByText("Adaeze Obi")).toBeTruthy();
  });

  test("a last name can go, a first name can't", async () => {
    await show(<PersonalDetailsScreen />);
    await press("details-name");
    await type("name-first", "");
    expect(await screen.findByTestId("name-save")).toBeDisabled();
    await type("name-first", "Ada");
    await type("name-last", "");
    await press("name-save");
    expect(await screen.findByText("Ada")).toBeTruthy();
  });

  test("changes the email only once its code comes back", async () => {
    await show(<PersonalDetailsScreen />);
    await press("details-email");
    await type("email-new", "ada.obi@example.com");
    await press("email-send");
    expect(
      await screen.findByText("We sent a 6-digit code to ada.obi@example.com."),
    ).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();

    await type("email-code", "111111");
    expect(await screen.findByText(/That code is wrong/)).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();

    // The last digit sends it.
    await type("email-code", CHANGE_CODE);
    expect(await screen.findByText("ada.obi@example.com")).toBeTruthy();
  });

  test("an email with an account of its own is refused", async () => {
    await show(<PersonalDetailsScreen />);
    await press("details-email");
    await type("email-new", bayo.email);
    await press("email-send");
    expect(
      await screen.findByText("That email already has a MoniMata account."),
    ).toBeTruthy();
    expect(hub.calls.changeCodes).toEqual([]);
  });

  test("sets a password with an emailed code, and stays signed in", async () => {
    await show(<PersonalDetailsScreen />);
    await press("details-password");
    await press("password-send");
    await type("password-code", CHANGE_CODE);
    await type("password-new", "weak");
    expect(await screen.findByTestId("password-save")).toBeDisabled();
    await type("password-new", NEW_PASSWORD);
    await press("password-save");
    await waitFor(() => expect(hub.passwordOf(ada.id)).toBe(NEW_PASSWORD));
    expect(hub.calls.changeCodes).toEqual([ada.email]);
    expect(useSession.getState().status).toBe("signedIn");
  });

  test("a sheet opened again starts empty", async () => {
    await show(<PersonalDetailsScreen />);
    await press("details-email");
    await type("email-new", "ada.obi@example.com");
    await press("details-email");
    expect((await screen.findByTestId("email-new")).props.value).toBe("");
  });

  test("leads to the forwarding address", async () => {
    await show(<PersonalDetailsScreen />);
    expect(await screen.findByText("ada@monimata.ng")).toBeTruthy();
    await press("details-alerts");
    expect(router.calls).toEqual([["push", "/bank-alerts"]]);
  });
});

test("About shows the logo and version, and opens the code and legal pages", async () => {
  await show(<AboutScreen />);
  expect(screen.getByLabelText("MoniMata")).toBeTruthy();
  expect(screen.getByText(`Version ${appVersion}`)).toBeTruthy();
  expect(screen.getByText("Desktop Technologies Limited")).toBeTruthy();
  for (const id of ["source", "licence", "terms", "privacy"]) {
    await press(`about-${id}`);
  }
  const opened = jest.mocked(WebBrowser.openBrowserAsync).mock.calls;
  expect(opened.map(([url]) => url)).toEqual([
    sourceUrl,
    licenceUrl,
    legalUrls.terms,
    legalUrls.privacy,
  ]);
});

describe("The lock's cover", () => {
  test("asks by itself, once, and then offers a button", async () => {
    phoneUnlock.gives = false;
    useAppLock.setState({ enabled: true, locked: true, asks: true });
    await show(<AppLockCover />);
    expect(await screen.findByText("MoniMata is locked")).toBeTruthy();
    await waitFor(() => expect(phoneUnlock.asked).toHaveLength(1));

    phoneUnlock.gives = true;
    await press("app-lock-unlock");
    await waitFor(() => expect(screen.queryByTestId("app-lock")).toBeNull());
    expect(phoneUnlock.asked).toHaveLength(2);
  });

  test("someone else can sign out from it, once it's confirmed", async () => {
    phoneUnlock.gives = false;
    useAppLock.setState({ enabled: true, locked: true });
    await show(<AppLockCover />);
    await fireEvent.press(await screen.findByLabelText("Sign out"));
    expect(await screen.findByText("Sign out?")).toBeTruthy();
    await press("app-lock-stay");
    expect(await screen.findByText("MoniMata is locked")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Sign out"));
    await press("app-lock-sign-out-confirm");
    await waitFor(() => expect(useSession.getState().status).toBe("signedOut"));
    expect(screen.queryByTestId("app-lock")).toBeNull();
  });

  test("covers the app while it's away without asking", async () => {
    useAppLock.setState({ enabled: true, covered: true });
    await show(<AppLockCover />);
    expect(screen.getByTestId("app-lock")).toBeTruthy();
    expect(screen.queryByTestId("app-lock-unlock")).toBeNull();
    expect(phoneUnlock.asked).toEqual([]);
  });
});
