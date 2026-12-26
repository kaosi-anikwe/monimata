// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Notifications settings: each change saves at once, a failed save goes
 * back, and the phone's own permission shows at the top while it's off.
 */
import type { NudgeSettings } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { HttpResponse } from "msw";
import { Linking } from "react-native";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { notifications, resetNotifications } from "@/test/notifications";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { NotificationSettingsScreen } from "../screens/NotificationSettingsScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

afterEach(() => settleQueries(queryClient));

let stored: NudgeSettings;
let patches: unknown[];
let devices: unknown[];

beforeEach(async () => {
  queryClient.clear();
  resetNotifications();
  notifications.status = "granted";
  patches = [];
  devices = [];
  stored = {
    enabled: true,
    updates_push: true,
    transactions_push: true,
    quiet_hours_start: "22:00",
    quiet_hours_end: "07:00",
    fatigue_limit: 3,
    language: "pidgin",
  };
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  server.use(
    api.get("/nudges/settings", ({ response }) => response(200).json(stored)),
    api.patch("/nudges/settings", async ({ request, response }) => {
      const change = (await request.json()) as Partial<NudgeSettings>;
      patches.push(change);
      stored = { ...stored, ...change };
      return response(200).json(stored);
    }),
    api.put("/devices", async ({ request, response }) => {
      devices.push(await request.json());
      return response(204).empty();
    }),
  );
});

function show() {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <NotificationSettingsScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

test("turning Updates off saves it", async () => {
  await show();
  const updates = await screen.findByTestId("setting-updates");
  fireEvent(updates, "onValueChange", false);
  await waitFor(() => expect(patches).toEqual([{ updates_push: false }]));
});

test("turning Transactions off saves it", async () => {
  await show();
  const transactions = await screen.findByTestId("setting-transactions");
  fireEvent(transactions, "onValueChange", false);
  await waitFor(() => expect(patches).toEqual([{ transactions_push: false }]));
});

test("picking a voice saves it", async () => {
  await show();
  await screen.findByTestId("setting-voice");
  expect(screen.getByLabelText("Voice, Pidgin")).toBeTruthy();
  fireEvent.press(screen.getByRole("menuitem", { name: "English" }));
  await waitFor(() => expect(patches).toEqual([{ language: "formal" }]));
  expect(await screen.findByLabelText("Voice, English")).toBeTruthy();
});

test("picking a daily limit saves it as a number", async () => {
  await show();
  await screen.findByTestId("setting-limit");
  fireEvent.press(screen.getByRole("menuitem", { name: "5 a day" }));
  await waitFor(() => expect(patches).toEqual([{ fatigue_limit: 5 }]));
});

test("a change that doesn't save goes back and says so", async () => {
  server.use(
    api.patch("/nudges/settings", ({ response }) =>
      response.untyped(HttpResponse.json({ detail: "Down" }, { status: 500 })),
    ),
  );
  await show();
  await screen.findByTestId("setting-voice");
  fireEvent.press(screen.getByRole("menuitem", { name: "English" }));
  expect(await screen.findByText(/That change didn't save/)).toBeTruthy();
  expect(screen.getByLabelText("Voice, Pidgin")).toBeTruthy();
});

test("equal quiet hours mean none", async () => {
  stored.quiet_hours_end = "22:00";
  await show();
  expect(await screen.findByText(/Pushes can come at any hour/)).toBeTruthy();
});

test("with notifications undecided, the top turns them on", async () => {
  notifications.status = "undetermined";
  await show();
  fireEvent.press(await screen.findByText("Turn on notifications"));
  await waitFor(() => expect(notifications.prompts).toBe(1));
  await waitFor(() => expect(devices).toHaveLength(1));
  expect(devices[0]).toMatchObject({
    token: notifications.token,
    time_zone: expect.any(String),
  });
  await waitFor(() =>
    expect(screen.queryByTestId("push-permission")).toBeNull(),
  );
});

test("with notifications refused, the top leads to the phone's settings", async () => {
  notifications.status = "denied";
  notifications.canAskAgain = false;
  const openSettings = jest
    .spyOn(Linking, "openSettings")
    .mockResolvedValue(undefined);
  await show();
  fireEvent.press(await screen.findByText("Open phone settings"));
  expect(openSettings).toHaveBeenCalled();
  expect(notifications.prompts).toBe(0);
});

test("with notifications allowed, there's nothing at the top", async () => {
  await show();
  await screen.findByTestId("setting-nudges");
  expect(screen.queryByTestId("push-permission")).toBeNull();
});
