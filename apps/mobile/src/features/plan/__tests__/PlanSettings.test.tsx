// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Plan } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { http, HttpResponse } from "msw";

import { useTransactionNotice } from "@/features/transactions/notice";
import { useWaiting, type Waiting } from "@/features/transactions/waiting";
import { useSession } from "@/lib/auth/session";
import { saveTokens } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import { resetRouter, router } from "@/test/router";
import {
  api,
  AUTH_URL,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { ThemeProvider } from "@/ui";

import { usePlanGone } from "../api/plan";
import { useClearExports } from "../exports";
import { PlanSettingsScreen } from "../screens/PlanSettingsScreen";
import { recordChange, useUndoStack } from "../undo";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));
jest.mock("expo-file-system", () => {
  const files: Record<string, string> = {};
  const under = (uri: string) =>
    Object.keys(files).filter((name) => name.startsWith(`${uri}/`));
  class Directory {
    uri: string;
    constructor(parent: string, name: string) {
      this.uri = `${parent}/${name}`;
    }
    get exists() {
      return under(this.uri).length > 0;
    }
    create() {}
    delete() {
      for (const name of under(this.uri)) delete files[name];
    }
  }
  class File {
    uri: string;
    constructor(folder: Directory, name: string) {
      this.uri = `${folder.uri}/${name}`;
    }
    create() {}
    write(text: string) {
      files[this.uri] = text;
    }
  }
  return { Directory, File, Paths: { cache: "cache:" }, files };
});

startMswServer();

const { files } = FileSystem as unknown as { files: Record<string, string> };
const shared = jest.mocked(Sharing.shareAsync);
const OTHER = "plan-2";

let plan: Plan;
/** What the app asked the API to do, in order. */
let asked: unknown[];
let others: string[];

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  shared.mockClear();
  for (const name of Object.keys(files)) delete files[name];
  asked = [];
  others = [];
  plan = {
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
  };
  useWaiting.setState({ items: [], sending: null, held: null });
  useUndoStack.setState({ done: [], undone: [], notice: null });
  useTransactionNotice.setState({ notice: null });
  useSession.setState({
    status: "signedIn",
    userId: ada.id,
    planId: PLAN_ID,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
  const until = Math.floor(Date.now() / 1000) + 3600;
  const tokens = {
    access_token: fakeJwt({ sub: ada.id, exp: until, acc: until, own: until }),
    refresh_token: "refresh",
  };
  await saveTokens(tokens);
  server.use(
    // Leaving a plan can change what the user has access to.
    http.post(`${AUTH_URL}/auth/refresh`, () => HttpResponse.json(tokens)),
    api.get("/plans", ({ response }) =>
      response(200).json(
        others.map((id) => ({
          id,
          name: "Another plan",
          currency: "NGN",
          role: "owner",
          member_count: 1,
          owner_name: "Ada Obi",
          is_locked: false,
          created_at: "2026-02-01T09:00:00Z",
        })),
      ),
    ),
    api.get("/plans/{plan_id}", ({ response }) => response(200).json(plan)),
    api.patch("/plans/{plan_id}", async ({ request, response }) => {
      const body = await request.json();
      asked.push(["update", body]);
      plan = { ...plan, ...(body as Partial<Plan>) };
      return response(200).json(plan);
    }),
    api.get("/plans/{plan_id}/accounts", ({ response }) =>
      response(200).json([]),
    ),
    api.get("/plans/{plan_id}/export", ({ response }) => {
      asked.push("export");
      return response.untyped(
        HttpResponse.text("Date,Account\r\n2026-12-01,OPay\r\n"),
      );
    }),
    api.post("/plans/{plan_id}/fresh-start", ({ response }) => {
      asked.push("fresh start");
      return response(204).empty();
    }),
    api.delete("/plans/{plan_id}", ({ response }) => {
      asked.push("delete");
      return response(204).empty();
    }),
  );
});

afterEach(() => settleQueries(queryClient));

function App({ children }: { children?: React.ReactNode }) {
  usePlanGone();
  useClearExports();
  return children;
}

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <App>
          <PlanSettingsScreen />
        </App>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await screen.findByTestId("plan-settings-name");
}

const press = (id: string) => fireEvent.press(screen.getByTestId(id));

test("renames the plan", async () => {
  await show();
  expect(screen.getByText("Ada's plan")).toBeTruthy();
  await press("plan-settings-name");
  await fireEvent.changeText(screen.getByLabelText("Name"), " Home ");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(asked).toEqual([["update", { name: "Home" }]]));
  expect(await screen.findByText("Home")).toBeTruthy();
});

test("the currency is fixed once the plan has transactions", async () => {
  await show();
  expect(screen.getByText("Nigerian Naira (₦ NGN)")).toBeTruthy();
  expect(
    screen.getByText("The currency can't change once a plan has transactions."),
  ).toBeTruthy();
  await press("plan-settings-currency");
  expect(screen.queryByLabelText("Search")).toBeNull();
  // Another currency is another plan.
  await press("plan-settings-another");
  expect(router.calls).toEqual([
    ["push", { pathname: "/new-plan", params: { another: "1" } }],
  ]);
});

test("a plan without transactions can change its currency", async () => {
  plan.has_transactions = false;
  await show();
  expect(screen.queryByTestId("plan-settings-another")).toBeNull();
  await press("plan-settings-currency");
  await fireEvent.changeText(screen.getByLabelText("Search"), "GHS");
  await fireEvent.press(screen.getByLabelText(/, GHS$/));
  await waitFor(() => expect(asked).toEqual([["update", { currency: "GHS" }]]));
  expect(await screen.findByText(/GHS\)$/)).toBeTruthy();
});

test("says why a currency couldn't change", async () => {
  plan.has_transactions = false;
  const detail = "This plan has transactions, so its currency can't change.";
  server.use(
    api.patch("/plans/{plan_id}", ({ response }) =>
      response.untyped(HttpResponse.json({ detail }, { status: 409 })),
    ),
  );
  await show();
  await press("plan-settings-currency");
  await fireEvent.changeText(screen.getByLabelText("Search"), "GHS");
  await fireEvent.press(screen.getByLabelText(/, GHS$/));
  expect(await screen.findByText(detail)).toBeTruthy();
});

test("exports a spreadsheet Excel reads, and keeps only the latest", async () => {
  await show();
  files["cache:/exports/older.csv"] = "older";
  await press("plan-settings-export");
  await waitFor(() => expect(shared).toHaveBeenCalledTimes(1));
  const [uri, options] = shared.mock.calls[0]!;
  expect(uri).toMatch(
    /^cache:\/exports\/Adas-plan-transactions-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  expect(options).toMatchObject({ mimeType: "text/csv" });
  expect(files).toEqual({
    [uri]: "\ufeffDate,Account\r\n2026-12-01,OPay\r\n",
  });
  // Signing out takes the app's screens down, and the file with them.
  await screen.unmount();
  expect(files).toEqual({});
});

test("says when the export fails", async () => {
  server.use(
    api.get("/plans/{plan_id}/export", ({ response }) =>
      response.untyped(HttpResponse.json({}, { status: 503 })),
    ),
  );
  await show();
  await press("plan-settings-export");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(shared).not.toHaveBeenCalled();
});

test("says who the plan is shared with, and leads to them", async () => {
  await show();
  expect(
    screen.getByText("Share this plan with a partner or family"),
  ).toBeTruthy();
  await press("plan-settings-together");
  expect(router.calls).toEqual([["push", "/together"]]);
  plan = { ...plan, role: "member", member_count: 2, owner_name: "Bayo" };
  await act(() => queryClient.invalidateQueries());
  expect(await screen.findByText("Shared by Bayo")).toBeTruthy();
  // Only its owner can start it again or delete it.
  expect(screen.queryByTestId("plan-settings-delete")).toBeNull();
});

test("a shared plan's sheets say it's for everyone in it", async () => {
  plan.member_count = 3;
  await show();
  expect(screen.getByText("Shared with 2 people")).toBeTruthy();
  await press("plan-settings-fresh-start");
  expect(
    screen.getByText("It starts fresh for everyone in this plan."),
  ).toBeTruthy();
  await press("plan-settings-delete");
  expect(screen.getByText(/are deleted, for everyone in it\./)).toBeTruthy();
});

test("a fresh start says what changes, then opens the Plan", async () => {
  recordChange(PLAN_ID, "c-1", "Assigned");
  await show();
  await press("plan-settings-fresh-start");
  expect(screen.getByText("This can't be undone.")).toBeTruthy();
  await press("fresh-start-export");
  await waitFor(() => expect(shared).toHaveBeenCalledTimes(1));
  await press("fresh-start-confirm");
  await waitFor(() => expect(router.calls).toEqual([["dismissTo", "/"]]));
  expect(asked).toEqual(["export", "fresh start"]);
  // What it cleared can't be brought back.
  expect(useUndoStack.getState().done).toEqual([]);
  expect(useTransactionNotice.getState().notice?.message).toBe(
    "Your plan starts fresh from today.",
  );
});

test("a fresh start that fails says why and changes nothing", async () => {
  server.use(
    api.post("/plans/{plan_id}/fresh-start", ({ response }) =>
      response.untyped(HttpResponse.json({}, { status: 503 })),
    ),
  );
  await show();
  await press("plan-settings-fresh-start");
  await press("fresh-start-confirm");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(router.calls).toEqual([]);
});

test("deleting the only plan leaves none, for the questionnaire", async () => {
  useWaiting.setState({
    items: [
      { id: "w-1", planId: PLAN_ID },
      { id: "w-2", planId: OTHER },
    ] as Waiting[],
  });
  await show();
  await press("plan-settings-delete");
  expect(screen.getByText("Delete “Ada's plan”?")).toBeTruthy();
  await press("delete-plan-confirm");
  await waitFor(() => expect(useSession.getState().planId).toBeNull());
  expect(asked).toEqual(["delete"]);
  expect(useWaiting.getState().items.map((item) => item.id)).toEqual(["w-2"]);
  expect(router.calls).toEqual([]);
});

test("deleting one of several opens another", async () => {
  others = [OTHER];
  await show();
  await press("plan-settings-delete");
  await press("delete-plan-confirm");
  await waitFor(() => expect(useSession.getState().planId).toBe(OTHER));
  await waitFor(() => expect(router.calls).toEqual([["dismissTo", "/"]]));
});

test("a plan deleted on another phone is left", async () => {
  others = [OTHER];
  await show();
  server.use(
    api.get("/plans/{plan_id}", ({ params, response }) =>
      params.plan_id === PLAN_ID
        ? response.untyped(
            HttpResponse.json({ detail: "Plan not found" }, { status: 404 }),
          )
        : response(200).json({ ...plan, id: OTHER, name: "Another plan" }),
    ),
  );
  await act(() => queryClient.invalidateQueries());
  await waitFor(() => expect(useSession.getState().planId).toBe(OTHER));
  expect(await screen.findByText("Another plan")).toBeTruthy();
});

test("someone else's plan can only be exported", async () => {
  plan.role = "member";
  plan.has_transactions = false;
  await show();
  await press("plan-settings-name");
  await press("plan-settings-currency");
  expect(screen.queryByLabelText("Search")).toBeNull();
  expect(screen.queryByTestId("plan-settings-fresh-start")).toBeNull();
  expect(screen.queryByTestId("plan-settings-delete")).toBeNull();
  await press("plan-settings-export");
  await waitFor(() => expect(asked).toEqual(["export"]));
});
