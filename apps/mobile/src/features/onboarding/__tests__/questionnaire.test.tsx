// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PlanTemplate } from "@monimata/shared-types";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { HttpResponse } from "msw";

import { forgetInvite, keepInvite } from "@/features/together/pending";
import { apiRequest } from "@/lib/api/client";
import {
  choosePlan,
  completeSignUp,
  hasOwnAccess,
  recheckAccess,
  requestSignUp,
  signIn,
  useSession,
  signOut,
} from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import {
  ada,
  createAuthHub,
  PASSWORD,
  SIGN_UP_CODE,
  type AuthHub,
} from "@/test/authHub";
import { wipePhone } from "@/test/phone";
import { store } from "@/test/purchases";
import { resetRouter, router } from "@/test/router";
import { api, PLAN_ID, server, startMswServer } from "@/test/server";
import { ThemeProvider } from "@/ui";

import { afterSignIn, continueSignedIn } from "../finish";
import { BuildingPage } from "../pages/BuildPages";
import { PaywallPage } from "../pages/PaywallPage";
import { ReadyPage } from "../pages/ReadyPage";
import { PreviewPage } from "../pages/PreviewPage";
import { DebtsPage, FirstNamePage, FunPage } from "../pages/QuestionPages";
import { SignInPage } from "../pages/SignInPage";
import { CreateAccountPage, VerifyEmailPage } from "../pages/SignUpPages";
import type { Frame } from "../stage/poses";
import {
  goTo,
  resetOnboarding,
  setAnswers,
  setPlanCurrency,
  setTemplate,
  useOnboarding,
} from "../store";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
  openBrowserAsync: jest.fn(),
}));

startMswServer();

// Google's account picker, answered with the account `mockGoogleAccount` names
// (the fake hub reads `google:<email>` tokens).
let mockGoogleAccount = "";
jest.mock("@/lib/auth/providers", () => ({
  ...jest.requireActual("@/lib/auth/providers"),
  googleSignInRequest: async () => ({
    id_token: `google:${mockGoogleAccount}`,
    first_name: null,
    last_name: null,
  }),
}));

const frame: Frame = { width: 402, height: 874, top: 47, bottom: 34 };
const NEW_PASSWORD = "Kobo2027!x"; // ggignore

const template: PlanTemplate = {
  groups: [
    { name: "Bills", categories: [{ name: "Rent", emoji: "🏠" }] },
    { name: "Debt", categories: [{ name: "Car loan", emoji: "🚗" }] },
  ],
};

let hub: AuthHub;
let templateRequests: unknown[];

beforeEach(() => {
  resetRouter();
  wipePhone();
  resetOnboarding();
  hub = createAuthHub();
  templateRequests = [];
  server.use(
    ...hub.handlers,
    api.post("/plan-templates", async ({ request, response }) => {
      templateRequests.push(await request.json());
      return response(200).json(template);
    }),
  );
  useSession.setState({
    status: "signedOut",
    userId: null,
    planId: null,
    accessUntil: null,
    endedBecause: null,
  });
  queryClient.clear();
});

function show(page: React.ReactElement) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>{page}</ThemeProvider>
    </QueryClientProvider>,
  );
}

const state = () => useOnboarding.getState();

/** Answers as if the questions were done, up to the preview. */
function answered() {
  setAnswers({
    firstName: "Adaeze",
    heardFrom: "friend_or_family",
    goals: ["pay_off_debt"],
    household: ["just_me"],
    debts: ["car_loan"],
    transport: ["bus"],
    fun: ["owambe"],
  });
  setTemplate(template);
}

describe("questions", () => {
  it("asks for a first name before going on", async () => {
    goTo("firstName");
    await show(<FirstNamePage />);
    const next = screen.getByRole("button", { name: "Continue" });
    expect(next).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("First name"), " Ada ");
    await fireEvent.press(next);
    expect(state()).toMatchObject({
      step: "heardFrom",
      answers: { firstName: "Ada" },
    });
  });

  it("won't take No debt with a debt", async () => {
    await show(<DebtsPage />);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Car loan" }));
    await fireEvent.press(
      screen.getByRole("checkbox", { name: "Credit card" }),
    );
    await fireEvent.press(screen.getByRole("checkbox", { name: "No debt" }));
    expect(state().answers.debts).toEqual(["none"]);
    expect(
      screen.getByRole("checkbox", { name: "Car loan" }),
    ).not.toBeChecked();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Car loan" }));
    expect(state().answers.debts).toEqual(["car_loan"]);
  });

  it("lets fun be skipped", async () => {
    goTo("fun");
    await show(<FunPage />);
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(state().step).toBe("building");
  });
});

describe("Building your plan", () => {
  it("builds the template from the answers, then shows it", async () => {
    answered();
    goTo("fun");
    goTo("building");
    setAnswers({ debts: ["car_loan"] }); // drops the template, as a change does
    await show(<BuildingPage frame={frame} />);
    expect(screen.getByText("Car loan payments")).toBeTruthy();
    await waitFor(() => expect(state().step).toBe("preview"), {
      timeout: 5000,
    });
    expect(state().template).toEqual(template);
    expect(state().history.at(-1)).toBe("fun");
    expect(templateRequests).toEqual([
      {
        goals: ["pay_off_debt"],
        household: ["just_me"],
        debts: ["car_loan"],
        transport: ["bus"],
        fun: ["owambe"],
      },
    ]);
  });

  it("offers to try again when the build fails", async () => {
    server.use(
      api.post("/plan-templates", ({ response }) =>
        response.untyped(
          HttpResponse.json({ detail: "Down" }, { status: 503 }),
        ),
      ),
    );
    goTo("building");
    await show(<BuildingPage frame={frame} />);
    const retry = await screen.findByRole(
      "button",
      { name: "Try again" },
      { timeout: 5000 },
    );
    expect(state().step).toBe("building");
    server.use(
      api.post("/plan-templates", ({ response }) =>
        response(200).json(template),
      ),
    );
    await fireEvent.press(retry);
    await waitFor(() => expect(state().step).toBe("preview"), {
      timeout: 5000,
    });
  });
});

describe("the preview", () => {
  it("shows the plan and goes on to Create account", async () => {
    answered();
    goTo("preview");
    await show(<PreviewPage />);
    expect(screen.getByText("Rent")).toBeTruthy();
    expect(screen.getByText("Car loan")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Looks good" }));
    expect(state().step).toBe("createAccount");
  });

  it("leaves out what's tapped, and takes it back", async () => {
    answered();
    goTo("preview");
    await show(<PreviewPage />);
    const rent = () => screen.getByRole("checkbox", { name: "Rent" });
    expect(rent()).toBeChecked();
    await fireEvent.press(rent());
    expect(rent()).not.toBeChecked();
    expect(state().leftOut).toEqual(["Rent"]);
    await fireEvent.press(rent());
    expect(rent()).toBeChecked();
    expect(state().leftOut).toEqual([]);
  });

  it("needs one category at least", async () => {
    answered();
    goTo("preview");
    await show(<PreviewPage />);
    for (const pill of screen.getAllByRole("checkbox"))
      await fireEvent.press(pill);
    const go = () => screen.getByRole("button", { name: "Looks good" });
    expect(go()).toBeDisabled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Rent" }));
    expect(go()).toBeEnabled();
  });

  it("goes back to the questions that shape the plan", async () => {
    answered();
    goTo("preview");
    await show(<PreviewPage />);
    await fireEvent.press(screen.getByRole("button", { name: "Edit options" }));
    expect(state().step).toBe("household");
  });
});

describe("Create account", () => {
  async function signUp(email: string) {
    answered();
    goTo("createAccount");
    const page = await show(<CreateAccountPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Email"), email);
    await fireEvent.changeText(screen.getByLabelText("Password"), NEW_PASSWORD);
    await fireEvent.press(
      screen.getByRole("button", { name: "Create account" }),
    );
    return page;
  }

  it("creates the account from the emailed code, then shows the paywall", async () => {
    const page = await signUp("chidi@example.com");
    await waitFor(() => expect(state().step).toBe("verifyEmail"));
    expect(hub.calls.signUpEmails).toEqual(["chidi@example.com"]);
    await page.unmount();

    await show(<VerifyEmailPage frame={frame} />);
    expect(screen.getByText(/chidi@example.com/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Code"), SIGN_UP_CODE);
    // The button ticks, then the paywall says who's signed in.
    await waitFor(() => expect(state().step).toBe("paywall"));
    expect(state()).toMatchObject({
      history: [],
      signedInAs: "chidi@example.com",
    });
    expect(useSession.getState()).toMatchObject({
      status: "signedIn",
      planId: null,
    });
    // Nothing is created until the trial starts.
    expect(hub.createdPlans).toEqual([]);
  }, 15_000); // several screens: slow when the whole suite runs at once

  it("explains a wrong code", async () => {
    const page = await signUp("chidi@example.com");
    await waitFor(() => expect(state().step).toBe("verifyEmail"));
    await page.unmount();
    await show(<VerifyEmailPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Code"), "000000");
    expect(await screen.findByText(/That code is wrong/)).toBeTruthy();
    expect(useSession.getState().status).toBe("signedOut");
  });

  it("says so when Google finds an existing account, then carries on", async () => {
    mockGoogleAccount = ada.email;
    answered();
    goTo("createAccount");
    await show(<CreateAccountPage frame={frame} />);
    await fireEvent.press(
      screen.getByRole("button", { name: "Continue with Google" }),
    );
    expect(
      await screen.findByRole("header", { name: "Welcome back" }),
    ).toBeTruthy();
    // Nothing has moved on yet, and the answers are still there. Ada could
    // open the app at once: onboarding holds the screen for the sheet.
    expect(state()).toMatchObject({
      step: "createAccount",
      answers: { firstName: "Adaeze" },
      holding: true,
    });

    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(screen.queryByRole("header", { name: "Welcome back" })).toBeNull();
    // Ada has a plan and a subscription: signed in, the app opens on it.
    expect(state()).toMatchObject({ signedInAs: ada.email, holding: false });
    expect(useSession.getState()).toMatchObject({
      status: "signedIn",
      planId: PLAN_ID,
    });
  });

  it("points a known email to Sign in", async () => {
    await signUp(ada.email);
    expect(
      await screen.findByText(
        "That email already has an account. Sign in instead.",
      ),
    ).toBeTruthy();
    expect(state().step).toBe("createAccount");
  });
});

describe("signed in without a plan", () => {
  beforeEach(() => {
    // Ada's account, before any plan.
    server.use(api.get("/plans", ({ response }) => response(200).json([])));
  });

  it("goes from Sign in to the questions", async () => {
    goTo("signIn");
    await show(<SignInPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Email"), ada.email);
    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(state().step).toBe("firstName"));
    expect(state()).toMatchObject({
      history: [],
      answers: { firstName: ada.first_name },
    });
    expect(useSession.getState()).toMatchObject({
      status: "signedIn",
      planId: null,
    });
  });

  it("creates the plan from the preview", async () => {
    answered();
    goTo("signIn");
    await show(<SignInPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Email"), ada.email);
    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(state().step).toBe("preview"));
    await screen.unmount();

    await show(<PreviewPage />);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Rent" }));
    await fireEvent.press(screen.getByRole("button", { name: "Looks good" }));
    await waitFor(() => expect(state().step).toBe("ready"));
    expect(hub.createdPlans).toHaveLength(1);
    expect(hub.createdPlans[0]?.body).toMatchObject({ leave_out: ["Rent"] });
    expect(state().newPlanId).not.toBeNull();
    // The app opens from Ready's "Start planning".
    expect(useSession.getState().planId).toBeNull();
  });

  it("finds a plan the phone doesn't know", async () => {
    server.resetHandlers(...hub.handlers);
    await signIn({ email: ada.email, password: PASSWORD });
    useSession.setState({ planId: null });
    continueSignedIn();
    await waitFor(() => expect(useSession.getState().planId).toBe(PLAN_ID));
  });
});

describe("the paywall", () => {
  const CHIDI = "chidi@example.com";

  /** A new account from the questionnaire, as Create account leaves it. */
  async function newAccount() {
    answered();
    setTemplate(template);
    await requestSignUp({
      email: CHIDI,
      password: NEW_PASSWORD,
      first_name: "Chidi",
    });
    await completeSignUp({ email: CHIDI, code: SIGN_UP_CODE });
    continueSignedIn();
    expect(state().step).toBe("paywall");
    // Buying tells the hub, as RevenueCat's webhook would.
    store().onPurchase = () => hub.subscribe(`user-${CHIDI}`);
  }

  it("starts the trial, creates the plan, then Ready opens the app", async () => {
    await newAccount();
    const paywall = await show(<PaywallPage />);
    expect(await screen.findByText("How your free trial works")).toBeTruthy();
    expect(screen.getByText("Day 28")).toBeTruthy();
    expect(screen.getByText(/₦45,000 per year/)).toBeTruthy();
    // Part way through onboarding, there's no way out.
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: "Start 30-day free trial" }),
    );
    await waitFor(() => expect(state().step).toBe("ready"), { timeout: 3000 });
    expect(store().purchases).toEqual(["monimata_yearly"]);
    expect(hub.createdPlans).toHaveLength(1);
    const planId = state().newPlanId!;
    expect(useSession.getState().planId).toBeNull();
    await paywall.unmount();

    await show(<ReadyPage frame={frame} />);
    expect(
      screen.getByRole("header", {
        name: "Your plan is ready. Welcome, Chidi!",
      }),
    ).toBeTruthy();
    expect(screen.getByText("Nigerian Naira (₦ NGN)")).toBeTruthy();
    await act(() => setPlanCurrency("GHS"));
    await fireEvent.press(
      screen.getByRole("button", { name: "Start planning" }),
    );
    await waitFor(() => expect(useSession.getState().planId).toBe(planId));
    expect(hub.planUpdates).toEqual([{ planId, body: { currency: "GHS" } }]);
  });

  it("opens the terms and the privacy policy", async () => {
    await newAccount();
    await show(<PaywallPage />);
    for (const [name, page] of [
      ["Terms", "terms-of-service"],
      ["Privacy Policy", "privacy-policy"],
    ] as const) {
      await fireEvent.press(await screen.findByRole("link", { name }));
      expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(
        `https://monimata.ng/${page}`,
      );
    }
  });

  it("stays quiet when the user backs out of the store", async () => {
    await newAccount();
    store().failNext = { userCancelled: true, code: "1" };
    await show(<PaywallPage />);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Start 30-day free trial" }),
    );
    await waitFor(() => expect(store().failNext).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(state().step).toBe("paywall");
    expect(hub.createdPlans).toEqual([]);
  });

  it("says when a restore finds nothing", async () => {
    await newAccount();
    await show(<PaywallPage />);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Restore purchase" }),
    );
    expect(
      await screen.findByText(/no MoniMata subscription on this/, undefined, {
        timeout: 6000,
      }),
    ).toBeTruthy();
    expect(store().restores).toBe(1);
    expect(state().step).toBe("paywall");
  }, 10_000);

  it("locks out a lapsed user, who can sign out or subscribe again", async () => {
    // The store would give a trial again: MoniMata gives one per user.
    hub.lapse(ada.id);
    await signIn({ email: ada.email, password: PASSWORD });
    continueSignedIn();
    expect(state().step).toBe("paywall");
    await show(<PaywallPage />);
    expect(await screen.findByText("Your subscription has ended")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Subscribe" })).toBeTruthy();
    expect(screen.queryByText(/free trial/)).toBeNull();

    store().onPurchase = () => hub.subscribe(ada.id);
    await fireEvent.press(screen.getByRole("button", { name: "Subscribe" }));
    // Their plan is still theirs: the app opens on it.
    await waitFor(() => expect(useSession.getState().planId).toBe(PLAN_ID), {
      timeout: 3000,
    });
    expect(useSession.getState().accessUntil).toBeGreaterThan(Date.now());
    expect(hub.createdPlans).toEqual([]);
  });

  it("says when a payment failed, and where to fix it", async () => {
    hub.lapse(ada.id);
    hub.describe(ada.id, { billing_issue: true, store: "play_store" });
    await signIn({ email: ada.email, password: PASSWORD });
    continueSignedIn();
    await show(<PaywallPage />);
    expect(
      await screen.findByText("Your payment didn't go through"),
    ).toBeTruthy();
    expect(screen.getByText("Fix your payment in Google Play")).toBeTruthy();
    expect(screen.queryByText("Your subscription has ended")).toBeNull();
  });

  it("shows no offer until it knows about the trial", async () => {
    let arrive = () => {};
    store().slow = new Promise((resolve) => (arrive = resolve));
    await newAccount();
    await show(<PaywallPage />);
    expect(await screen.findByLabelText("Loading your offer")).toBeTruthy();
    expect(screen.queryByText("Subscribe to MoniMata")).toBeNull();
    arrive();
    expect(await screen.findByText("How your free trial works")).toBeTruthy();
  });

  it("lets a lapsed user sign out instead", async () => {
    hub.lapse(ada.id);
    await signIn({ email: ada.email, password: PASSWORD });
    continueSignedIn();
    await show(<PaywallPage />);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Sign out" }),
    );
    await waitFor(() => expect(useSession.getState().status).toBe("signedOut"));
  });

  it("lets anyone take their data out or leave without paying", async () => {
    hub.lapse(ada.id);
    await signIn({ email: ada.email, password: PASSWORD });
    continueSignedIn();
    const lapsed = await show(<PaywallPage />);
    await fireEvent.press(
      await screen.findByRole("button", {
        name: "Export your data or delete your account",
      }),
    );
    expect(router.calls).toEqual([["push", "/delete-account"]]);
    await lapsed.unmount();

    // A new account has nothing to export yet.
    await signOut();
    await newAccount();
    await show(<PaywallPage />);
    expect(
      await screen.findByRole("button", { name: "Delete account" }),
    ).toBeTruthy();
  });

  describe("with a plan someone shares", () => {
    /** Signed in, with only Ada's plan, and no trial of their own yet. */
    async function shared() {
      await newAccount();
      const { userId } = useSession.getState();
      const plan = hub.invite("abc", ada, "Home");
      await apiRequest("post", "/invites/{code}/accept", {
        params: { path: { code: "abc" } },
      });
      await recheckAccess();
      choosePlan(plan.id);
      return { userId: userId!, plan };
    }

    it("says whose subscription ended, and offers one of their own", async () => {
      const { userId, plan } = await shared();
      hub.lapse(ada.id);
      hub.plans.set(userId, [{ ...plan, is_locked: true }]);
      await act(() => recheckAccess());
      await show(<PaywallPage />);
      expect(
        await screen.findByText("Ada's subscription has ended"),
      ).toBeTruthy();
      expect(screen.getByText("“Home” is locked")).toBeTruthy();
      expect(
        await screen.findByRole("button", { name: "Start 30-day free trial" }),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", {
          name: "Export your data or delete your account",
        }),
      ).toBeTruthy();
    });

    it("offers to open the plan they already have, if that's locked too", async () => {
      const { userId, plan } = await shared();
      hub.lapse(ada.id);
      hub.plans.set(userId, [
        { ...plan, is_locked: true },
        { ...plan, id: "own", name: "Mine", role: "owner", is_locked: true },
      ]);
      await act(() => recheckAccess());
      await show(<PaywallPage />);
      expect(await screen.findByText("Or open “Mine” again")).toBeTruthy();
      expect(screen.queryByText("Or have a plan of your own")).toBeNull();
    });

    it("isn't seen on the way from signing up to the invite", async () => {
      await newAccount();
      keepInvite("abc");
      useOnboarding.setState({ step: "verifyEmail", holding: true });
      afterSignIn({ email: CHIDI });
      expect(state().holding).toBe(false);
      expect(state().step).toBe("verifyEmail");
      // Behind the invite's page by then, for someone who says "Not now".
      await waitFor(() => expect(state().step).toBe("paywall"));
      forgetInvite();
    });

    it("sells them their own from in the app, trial included", async () => {
      await shared();
      const close = jest.fn();
      await show(<PaywallPage onClose={close} />);
      await fireEvent.press(
        await screen.findByRole("button", { name: "Start 30-day free trial" }),
      );
      // The title is what they came for.
      expect(screen.getByText("A plan of your own")).toBeTruthy();
      await waitFor(() => expect(close).toHaveBeenCalled(), { timeout: 3000 });
      expect(hasOwnAccess()).toBe(true);
      // It leaves them where they were: no plan is made for them.
      expect(hub.createdPlans).toEqual([]);
    });
  });

  it("says what it opens, not what ended, to someone who came by choice", async () => {
    const [plan] = hub.plans.get(ada.id)!;
    hub.lapse(ada.id);
    hub.plans.set(ada.id, [{ ...plan!, is_locked: true }]);
    await signIn({ email: ada.email, password: PASSWORD });
    const { unmount } = await show(<PaywallPage onClose={jest.fn()} />);
    expect(await screen.findByText("A plan of your own")).toBeTruthy();
    expect(
      await screen.findByText(`“${plan!.name}” opens again too`),
    ).toBeTruthy();
    await unmount();
    await show(<PaywallPage onClose={jest.fn()} opens={plan!.id} />);
    expect(await screen.findByText(`Open “${plan!.name}” again`)).toBeTruthy();
    expect(screen.queryByText("Your subscription has ended")).toBeNull();
  });

  it("lets an owner who stopped paying hand a shared plan over", async () => {
    const [plan] = hub.plans.get(ada.id)!;
    hub.lapse(ada.id);
    hub.plans.set(ada.id, [{ ...plan!, member_count: 2, is_locked: true }]);
    await signIn({ email: ada.email, password: PASSWORD });
    continueSignedIn();
    await show(<PaywallPage />);
    await fireEvent.press(
      await screen.findByRole("button", { name: /^Hand “.*” over to/ }),
    );
    expect(router.calls).toEqual([
      ["push", { pathname: "/together", params: { plan: plan!.id } }],
    ]);
  });
});
