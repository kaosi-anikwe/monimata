import type { PlanTemplate } from "@monimata/shared-types";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { useSession } from "@/lib/auth/session";
import {
  ada,
  createAuthHub,
  PASSWORD,
  SIGN_UP_CODE,
  type AuthHub,
} from "@/test/authHub";
import { wipePhone } from "@/test/phone";
import { api, server, startMswServer } from "@/test/server";
import { ThemeProvider } from "@/ui";

import { BuildingPage } from "../pages/BuildPages";
import { PreviewPage } from "../pages/PreviewPage";
import { DebtsPage, FirstNamePage, FunPage } from "../pages/QuestionPages";
import { SignInPage } from "../pages/SignInPage";
import { CreateAccountPage, VerifyEmailPage } from "../pages/SignUpPages";
import type { Frame } from "../stage/poses";
import {
  goTo,
  resetOnboarding,
  setAnswers,
  setTemplate,
  useOnboarding,
} from "../store";

startMswServer();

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
    endedBecause: null,
  });
});

function show(page: React.ReactElement) {
  return render(<ThemeProvider>{page}</ThemeProvider>);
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

  it("creates the account from the emailed code, then the plan", async () => {
    const page = await signUp("chidi@example.com");
    await waitFor(() => expect(state().step).toBe("verifyEmail"));
    expect(hub.calls.signUpEmails).toEqual(["chidi@example.com"]);
    await page.unmount();

    await show(<VerifyEmailPage frame={frame} />);
    expect(screen.getByText(/chidi@example.com/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Code"), SIGN_UP_CODE);
    await waitFor(() => expect(useSession.getState().planId).not.toBeNull());
    expect(useSession.getState().status).toBe("signedIn");
    expect(hub.createdPlans).toEqual([
      {
        userId: "user-chidi@example.com",
        body: {
          onboarding: {
            heard_from: "friend_or_family",
            goals: ["pay_off_debt"],
            household: ["just_me"],
            debts: ["car_loan"],
            transport: ["bus"],
            fun: ["owambe"],
          },
        },
      },
    ]);
  });

  it("explains a wrong code", async () => {
    const page = await signUp("chidi@example.com");
    await waitFor(() => expect(state().step).toBe("verifyEmail"));
    await page.unmount();
    await show(<VerifyEmailPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Code"), "000000");
    expect(await screen.findByText(/That code is wrong/)).toBeTruthy();
    expect(useSession.getState().status).toBe("signedOut");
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
    await fireEvent.press(screen.getByRole("button", { name: "Looks good" }));
    await waitFor(() => expect(useSession.getState().planId).not.toBeNull());
    expect(hub.createdPlans).toHaveLength(1);
  });
});
