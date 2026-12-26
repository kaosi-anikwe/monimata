// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AiKey } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

import { useSession } from "@/lib/auth/session";
import { saveAccessToken } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, fakeJwt } from "@/test/authHub";
import {
  api,
  PLAN_ID,
  server,
  settleQueries,
  startMswServer,
} from "@/test/server";
import { motion, ThemeProvider } from "@/ui";

import { AiSettingsScreen } from "../screens/AiSettingsScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));

startMswServer();

const SECRET = "AIza-the-users-own-key";
const theirs = (change: Partial<AiKey> = {}): AiKey => ({
  provider: "gemini",
  problem: null,
  added_at: new Date().toISOString(),
  filed_this_month: 0,
  ...change,
});

let key: AiKey | null;
let sent: unknown[];
/** What the API says when it refuses a key. */
let refusal: string | null;

beforeEach(async () => {
  queryClient.clear();
  key = null;
  sent = [];
  refusal = null;
  jest.mocked(WebBrowser.openBrowserAsync).mockClear();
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
    api.get("/ai", ({ response }) => response(200).json({ key })),
    api.put("/ai/key", async ({ request, response }) => {
      const body = await request.json();
      sent.push(body);
      if (refusal) return response(422).json({ detail: refusal });
      key = theirs({ provider: body.provider });
      return response(200).json(key);
    }),
    api.delete("/ai/key", ({ response }) => {
      key = null;
      return response(204).empty();
    }),
  );
});

afterEach(() => settleQueries(queryClient));

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AiSettingsScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function enter(value: string) {
  await fireEvent.changeText(screen.getByTestId("ai-key-field"), value);
  await fireEvent.press(screen.getByTestId("ai-key-save"));
}

test("says what's sent, names included, before a key is added", async () => {
  await show();
  expect(await screen.findByTestId("ai-provider-gemini")).toBeOnTheScreen();
  expect(screen.getByText(/which can name people/)).toBeOnTheScreen();
  expect(screen.getByText(/^Amounts, balances, accounts/)).toBeOnTheScreen();
  expect(screen.queryByTestId("ai-key-remove")).toBeNull();
});

test("says what Google does on its free plan before a Gemini key is added", async () => {
  await show();
  await fireEvent.press(await screen.findByTestId("ai-provider-gemini"));
  expect(screen.getByText("Add your Gemini key")).toBeOnTheScreen();
  expect(screen.getByText(/people there may read it/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("ai-key-get"));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
    "https://aistudio.google.com/api-keys",
  );
});

test("a key is sent, and the page shows it without showing the key", async () => {
  await show();
  await fireEvent.press(await screen.findByTestId("ai-provider-anthropic"));
  await enter(`  ${SECRET} `);
  expect(await screen.findByTestId("ai-key-remove")).toBeOnTheScreen();
  expect(sent).toEqual([{ provider: "anthropic", key: SECRET }]);
  expect(screen.getByText("None yet")).toBeOnTheScreen();
  // The sheet keeps its words while it closes.
  expect(screen.queryByText("Replace your key")).toBeNull();
  expect(JSON.stringify(queryClient.getQueryCache().getAll())).not.toContain(
    SECRET,
  );
});

test("a key that doesn't work says why, until it's changed", async () => {
  refusal = "OpenAI didn't accept this key. Check that you copied all of it.";
  await show();
  await fireEvent.press(await screen.findByTestId("ai-provider-openai"));
  await enter("wrong");
  expect(await screen.findByText(refusal)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByTestId("ai-key-field"), "wrong-er");
  expect(screen.queryByText(refusal)).toBeNull();
  expect(screen.queryByTestId("ai-key-remove")).toBeNull();
});

test("nothing is sent without a key", async () => {
  await show();
  await fireEvent.press(await screen.findByTestId("ai-provider-openai"));
  await enter("   ");
  expect(sent).toEqual([]);
});

test("a key can be replaced with another provider's", async () => {
  key = theirs({ filed_this_month: 36 });
  await show();
  expect(await screen.findByText("36 transactions")).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("ai-key-replace"));
  await fireEvent.press(screen.getByTestId("ai-key-provider-openai"));
  expect(screen.getByText(/even if you pay for ChatGPT/)).toBeOnTheScreen();
  await enter(SECRET);
  await waitFor(() =>
    expect(sent).toEqual([{ provider: "openai", key: SECRET }]),
  );
});

test("removing it goes back to choosing a provider", async () => {
  key = theirs();
  await show();
  await fireEvent.press(await screen.findByTestId("ai-key-remove"));
  await fireEvent.press(screen.getByTestId("ai-key-remove-confirm"));
  expect(await screen.findByTestId("ai-provider-gemini")).toBeOnTheScreen();
});

test("a refused key asks for a new one", async () => {
  key = theirs({ problem: "refused" });
  await show();
  expect(
    await screen.findByText(/^Gemini no longer accepts this key/),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId("ai-problem-action"));
  expect(screen.getByText("Replace your key")).toBeOnTheScreen();
});

test("without credit it leads to the provider's billing page", async () => {
  key = theirs({ provider: "openai", problem: "no_credit" });
  await show();
  await fireEvent.press(await screen.findByTestId("ai-problem-action"));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
    expect.stringContaining("platform.openai.com/settings"),
  );
});

test("what it files shows as it happens", async () => {
  key = theirs();
  await show();
  expect(await screen.findByText("None yet")).toBeOnTheScreen();
  key = theirs({ filed_this_month: 1 });
  await act(async () => {
    await queryClient.invalidateQueries();
    // The count rolls up to it.
    await new Promise((done) => setTimeout(done, motion.duration.roll + 100));
  });
  expect(screen.getByText("1 transaction")).toBeOnTheScreen();
});

test("a failure to load can be tried again", async () => {
  server.use(
    api.get("/ai", ({ response }) =>
      response.untyped(Response.json({ detail: "No" }, { status: 403 })),
    ),
  );
  await show();
  expect(await screen.findByText("This didn’t load")).toBeOnTheScreen();
  server.use(api.get("/ai", ({ response }) => response(200).json({ key })));
  await fireEvent.press(screen.getByText("Try again"));
  expect(await screen.findByTestId("ai-provider-gemini")).toBeOnTheScreen();
});
