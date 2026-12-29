// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What's counted in onboarding: once a phone, and nothing private. */
import { waitFor } from "@testing-library/react-native";

import { clearTokens, saveTokens } from "@/lib/auth/tokens";
import { deviceStorage } from "@/lib/storage/storage";
import { api, server, startMswServer } from "@/test/server";

import { countProgress } from "../counts";
import {
  goBack,
  goTo,
  resetOnboarding,
  setAnswers,
  showPaywall,
  showReady,
} from "../store";

startMswServer();

let sent: unknown[];
let signedInAs: (string | null)[];
let stop: () => void;

beforeEach(() => {
  deviceStorage().clearAll();
  resetOnboarding();
  sent = [];
  signedInAs = [];
  server.use(
    api.post("/counts/onboarding", async ({ request, response }) => {
      signedInAs.push(request.headers.get("Authorization"));
      sent.push(await request.json());
      return response(204).empty();
    }),
  );
  stop = countProgress();
});
afterEach(() => stop());

test("each question as it's reached, with only the two answers we count", async () => {
  goTo("intro");
  goTo("firstName");
  setAnswers({ firstName: "Ada" });
  goTo("heardFrom");
  setAnswers({ heardFrom: "tiktok" });
  goTo("goals");
  setAnswers({ goals: ["pay_off_debt"] });
  goTo("socialProof");
  goTo("letsBuild");
  goTo("household");
  setAnswers({ household: ["children"] });
  goTo("debts");
  setAnswers({ debts: ["car_loan"] });
  goTo("transport");
  goTo("fun");
  goTo("building");
  await waitFor(() => expect(sent).toHaveLength(8));
  expect(sent).toEqual(
    expect.arrayContaining([
      { reached: "first_name" },
      { reached: "heard_from" },
      { reached: "goals", heard_from: "tiktok" },
      { reached: "household", goals: ["pay_off_debt"] },
      { reached: "debts" },
      { reached: "transport" },
      { reached: "fun" },
      { reached: "finished" },
    ]),
  );
});

test("the steps after the questions, without saying who's signed in", async () => {
  goTo("building");
  goTo("preview");
  goTo("createAccount");
  goTo("verifyEmail");
  await saveTokens({ access_token: "access", refresh_token: "refresh" });
  showPaywall();
  showReady("plan");
  await waitFor(() => expect(sent).toHaveLength(4));
  expect(sent).toEqual(
    expect.arrayContaining([
      { reached: "finished" },
      { reached: "create_account" },
      { reached: "paywall" },
      { reached: "ready" },
    ]),
  );
  expect(signedInAs).toEqual([null, null, null, null]);
  await clearTokens();
});

test("someone signing in straight to the paywall isn't counted", async () => {
  showPaywall();
  goTo("firstName");
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual([{ reached: "first_name" }]);
});

test("going back, or starting again, counts nothing twice", async () => {
  goTo("firstName");
  goTo("heardFrom");
  goBack();
  goTo("heardFrom");
  resetOnboarding();
  goTo("firstName");
  goTo("heardFrom");
  setAnswers({ heardFrom: "x" });
  goTo("goals");
  await waitFor(() => expect(sent).toHaveLength(3));
  expect(sent).toContainEqual({ reached: "goals", heard_from: "x" });
});

test("a question they come back to later is counted then", async () => {
  stop();
  goTo("debts");
  stop = countProgress();
  await waitFor(() => expect(sent).toEqual([{ reached: "debts" }]));
});

test("one that can't be sent bothers nobody", async () => {
  let tried = 0;
  server.use(
    api.post("/counts/onboarding", ({ response }) => {
      tried += 1;
      return response.untyped(new Response(null, { status: 500 }));
    }),
  );
  goTo("firstName");
  await waitFor(() => expect(tried).toBe(1));
});
