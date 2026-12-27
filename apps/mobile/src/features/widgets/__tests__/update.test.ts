// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** When the widgets are drawn again, and with what. */
import { waitFor } from "@testing-library/react-native";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { useAppLock } from "@/lib/lock/appLock";
import { setAmountsHidden } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";
import { ada, fakeJwt } from "@/test/authHub";
import { budget } from "@/test/budget";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { streak } from "@/test/streak";

import { chooseCategory, setOpacity } from "../settings";
import type { WidgetName, WidgetProps } from "../types";
import { drawWidgets, followWidgets, refreshWidgets } from "../update";

const mockDraw = jest.fn((_name: string, _props: object) => {});
jest.mock("../widgets", () => ({
  draw: (name: string, props: object) => mockDraw(name, props),
}));
jest.mock("@/lib/auth/session", () => ({
  ...jest.requireActual<typeof import("@/lib/auth/session")>(
    "@/lib/auth/session",
  ),
  // The session is set below, as if already restored.
  restoreSession: async () => {},
}));

startMswServer();
afterEach(() => settleQueries(queryClient));

let toReview: number;
let locked: boolean;

/** What the widget was last given. */
function says(name: WidgetName): WidgetProps {
  const calls = mockDraw.mock.calls.filter(([drawn]) => drawn === name);
  return calls.at(-1)?.[1] as WidgetProps;
}
const readyToAssign = () => says("Available").headline?.text;

beforeEach(async () => {
  queryClient.clear();
  userStorage(ada.id).clearAll();
  setAmountsHidden(false);
  useAppLock.setState({ enabled: false });
  setOpacity("100");
  toReview = 3;
  locked = false;
  // First: the token says when access ends, too.
  await saveAccessToken(
    fakeJwt({ sub: ada.id, exp: Date.now() / 1000 + 3600 }),
  );
  useSession.setState({ status: "signedOut", userId: null, planId: null });
  drawWidgets();
  mockDraw.mockClear();
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
  });
  const plan = {
    id: PLAN_ID,
    name: "Ada's plan",
    currency: "NGN",
    role: "owner" as const,
    member_count: 1,
    owner_name: "Ada Obi",
    created_at: "2026-01-01T09:00:00Z",
  };
  server.use(
    api.get("/plans", ({ response }) =>
      response(200).json([{ ...plan, is_locked: locked }]),
    ),
    api.get("/plans/{plan_id}", ({ response }) =>
      response(200).json({
        ...plan,
        is_locked: locked,
        has_transactions: true,
        members: [],
      }),
    ),
    api.get("/plans/{plan_id}/budget", ({ query, response }) =>
      response(200).json(budget(query.get("month") ?? "")),
    ),
    api.get("/plans/{plan_id}/top-priorities", ({ response }) =>
      response(200).json({ category_ids: ["rent"] }),
    ),
    api.get("/plans/{plan_id}/review/count", ({ response }) =>
      response(200).json({ count: toReview }),
    ),
    api.get("/streak", ({ response }) => response(200).json(streak(12))),
  );
});

test("a push with the app closed reads everything they show", async () => {
  await refreshWidgets();
  expect(says("ToReview")).toMatchObject({
    headline: { text: "3" },
    streak: { text: "12-day streak" },
  });
  expect(readyToAssign()).toBe("₦12,000.00");
  expect(says("TopPriorities").rows).toHaveLength(1);
  expect(says("EverydaySpendings").rows).toHaveLength(1);
});

test("only the widgets that changed are drawn again", async () => {
  await refreshWidgets();
  mockDraw.mockClear();
  toReview = 2;
  await refreshWidgets();
  expect(mockDraw.mock.calls.map(([name]) => name)).toEqual(["ToReview"]);
});

test("the category the user chose, kept for its plan", async () => {
  await refreshWidgets();
  chooseCategory("rent");
  drawWidgets();
  expect(says("Available").title).toBe("🏠 Rent");
  useSession.setState({ planId: "plan-2" });
  useSession.setState({ planId: PLAN_ID });
  drawWidgets();
  expect(says("Available").title).toBe("🏠 Rent");
  chooseCategory(null);
  drawWidgets();
  expect(says("Available").title).toBe("Ready to Assign");
});

test("amounts show whatever the app hides or locks", async () => {
  useAppLock.setState({ enabled: true });
  setAmountsHidden(true);
  await refreshWidgets();
  expect(readyToAssign()).toBe("₦12,000.00");
});

test("a see-through background, and all its text in the main colour", async () => {
  setOpacity("70");
  await refreshWidgets();
  const { light, dark } = says("Available").colors;
  expect(light.background).toMatch(/^#[0-9A-Fa-f]{6}B3$/);
  expect(dark.background).toMatch(/^#[0-9A-Fa-f]{6}B3$/);
  expect(light.danger).toBe(light.primary);
});

test("a locked plan shows none of its figures", async () => {
  locked = true;
  await refreshWidgets();
  expect(says("Available")).toMatchObject({
    line: "This plan is locked. Open MoniMata to see why.",
  });
  expect(says("Available").headline).toBeUndefined();
});

test("while the app is open they follow it, and signing out empties them", async () => {
  await refreshWidgets();
  const stop = followWidgets();
  chooseCategory("rent");
  await waitFor(() => expect(says("Available").title).toBe("🏠 Rent"));
  useSession.setState({ status: "signedOut", userId: null, planId: null });
  await waitFor(() =>
    expect(says("Available").line).toBe("Open MoniMata to get started."),
  );
  expect(says("TopPriorities").rows).toBeUndefined();
  stop();
});
