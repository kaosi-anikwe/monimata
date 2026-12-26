// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Who shares a plan: inviting, removing, handing it over and leaving. */
import type { PlanSummary, Together } from "@monimata/shared-types";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { Share } from "react-native";

import { useTransactionNotice } from "@/features/transactions/notice";
import { useSession } from "@/lib/auth/session";
import { saveTokens } from "@/lib/auth/tokens";
import { queryClient } from "@/lib/query/queryClient";
import { ada, bayo, fakeJwt } from "@/test/authHub";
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

import { TogetherScreen } from "../screens/TogetherScreen";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

startMswServer();

const LINK = "https://monimata.ng/join?code=abc";
const shareSheet = jest
  .spyOn(Share, "share")
  .mockResolvedValue({ action: "sharedAction", activityType: undefined });

let plan: PlanSummary;
let together: Together;
let asked: unknown[];

const member = (
  user_id: string,
  name: string,
  over: Partial<Together["members"][number]> = {},
): Together["members"][number] => ({
  user_id,
  name,
  role: "member",
  joined_at: "2026-12-20T09:00:00Z",
  take_over: "yes",
  ...over,
});

beforeEach(async () => {
  queryClient.clear();
  resetRouter();
  shareSheet.mockClear();
  asked = [];
  useTransactionNotice.setState({ notice: null });
  plan = {
    id: PLAN_ID,
    name: "Home",
    currency: "NGN",
    role: "owner",
    member_count: 1,
    owner_name: "Ada Obi",
    is_locked: false,
    created_at: "2026-01-01T09:00:00Z",
  };
  together = {
    members: [
      member(ada.id, "Ada Obi", { role: "owner", take_over: null }),
      member(bayo.id, "Bayo"),
    ],
    invites: [],
    places_left: 2,
    known: [],
  };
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
    http.post(`${AUTH_URL}/auth/refresh`, () => HttpResponse.json(tokens)),
    api.get("/plans", ({ response }) => response(200).json([plan])),
    api.get("/plans/{plan_id}/together", ({ response }) =>
      response(200).json(together),
    ),
    api.post("/plans/{plan_id}/invites", async ({ request, response }) => {
      const { user_id } = await request.json();
      asked.push(["invite", user_id]);
      return response(201).json({
        id: "invite-1",
        name: user_id ? "Chidi" : null,
        link: user_id ? null : LINK,
        expires_at: "2027-01-03T09:00:00Z",
      });
    }),
    api.delete(
      "/plans/{plan_id}/invites/{invite_id}",
      ({ params, response }) => {
        asked.push(["cancel", params.invite_id]);
        return response(204).empty();
      },
    ),
    api.delete("/plans/{plan_id}/members/{user_id}", ({ params, response }) => {
      asked.push(["remove", params.user_id]);
      return response(204).empty();
    }),
    api.post("/plans/{plan_id}/owner", async ({ request, response }) => {
      asked.push(["owner", (await request.json()).user_id]);
      return response(204).empty();
    }),
  );
});

afterEach(() => settleQueries(queryClient));

async function show() {
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TogetherScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await screen.findByText("People");
}

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const said = () => useTransactionNotice.getState().notice?.message;

describe("the owner", () => {
  test("starts by inviting someone with a link to send", async () => {
    together = { ...together, members: [together.members[0]!], places_left: 3 };
    await show();
    expect(screen.getByText("Plan money together")).toBeTruthy();
    expect(screen.getByText("Ada Obi (you)")).toBeTruthy();
    expect(screen.getByText(/invite 3 more people, at no extra/)).toBeTruthy();

    await press("together-invite");

    await waitFor(() => expect(shareSheet).toHaveBeenCalled());
    expect(shareSheet.mock.calls[0]![0]).toEqual({
      message: `Join my plan “Home” on MoniMata: ${LINK}`,
    });
    expect(asked).toEqual([["invite", null]]);
  });

  test("sends a waiting link again, or cancels it", async () => {
    together.invites = [
      {
        id: "invite-1",
        name: null,
        link: LINK,
        expires_at: "2027-01-03T09:00:00Z",
      },
    ];
    await show();
    await press("together-invite-invite-1");
    await press("invite-share");
    expect(shareSheet).toHaveBeenCalledTimes(1);
    await press("invite-cancel");
    await waitFor(() => expect(asked).toEqual([["cancel", "invite-1"]]));
  });

  test("picks someone from another plan, even with no places left", async () => {
    together = {
      ...together,
      places_left: 0,
      known: [{ user_id: "user-chidi", name: "Chidi" }],
    };
    await show();
    await press("together-invite");
    // A new person would be a fourth.
    await press("who-new");
    await press("who-user-chidi");
    await waitFor(() => expect(asked).toEqual([["invite", "user-chidi"]]));
    expect(shareSheet).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(said()).toBe("Chidi can join from their Updates."),
    );
  });

  test("can't invite a fourth", async () => {
    together.places_left = 0;
    await show();
    expect(screen.queryByTestId("together-invite")).toBeNull();
    expect(screen.getByText(/three people, the most you can/)).toBeTruthy();
  });

  test("removes someone once it's said what that changes", async () => {
    await show();
    await press(`together-${bayo.id}`);
    await press("person-take-out");
    expect(asked).toEqual([]);
    expect(screen.getByText(/accounts they added are closed/)).toBeTruthy();
    await press("person-remove-confirm");
    await waitFor(() => expect(asked).toEqual([["remove", bayo.id]]));
  });

  test("hands it over to someone who has a subscription", async () => {
    await show();
    await press(`together-${bayo.id}`);
    await press("person-make-owner");
    await press("person-owner-confirm");
    await waitFor(() => expect(asked).toEqual([["owner", bayo.id]]));
  });

  test("but not to someone who hasn't", async () => {
    together.members[1]!.take_over = "needs_subscription";
    await show();
    await press(`together-${bayo.id}`);
    expect(screen.getByText(/need their own subscription first/)).toBeTruthy();
    await press("person-make-owner");
    expect(screen.queryByTestId("person-owner-confirm")).toBeNull();
  });

  test("who stopped paying can hand it over, and not invite", async () => {
    plan.is_locked = true;
    await show();
    expect(screen.getByText("Your subscription has ended")).toBeTruthy();
    expect(screen.queryByTestId("together-invite")).toBeNull();
    await press(`together-${bayo.id}`);
    expect(screen.getByTestId("person-make-owner")).toBeTruthy();
  });
});

describe("someone it's shared with", () => {
  beforeEach(() => {
    plan = { ...plan, role: "member", owner_name: "Bayo", member_count: 2 };
    together = {
      members: [
        member(ada.id, "Ada Obi", { take_over: null }),
        member(bayo.id, "Bayo", { role: "owner", take_over: null }),
      ],
      invites: [],
      places_left: 0,
      known: [],
    };
  });

  test("sees who's in it, and can only leave", async () => {
    await show();
    expect(screen.getByText("Ada Obi (you)")).toBeTruthy();
    expect(screen.getByText("Owner")).toBeTruthy();
    expect(screen.queryByTestId("together-invite")).toBeNull();
    await press(`together-${bayo.id}`);
    expect(screen.queryByTestId("person-take-out")).toBeNull();

    server.use(api.get("/plans", ({ response }) => response(200).json([])));
    await press("together-leave");
    await press("leave-confirm");

    await waitFor(() => expect(useSession.getState().planId).toBeNull());
    expect(asked).toEqual([["remove", ada.id]]);
    await waitFor(() => expect(said()).toBe("You've left Home."));
    expect(router.calls).toEqual([]);
  });

  test("is told whose subscription locked it", async () => {
    plan.is_locked = true;
    await show();
    expect(screen.getByText("Bayo's subscription has ended")).toBeTruthy();
  });
});
