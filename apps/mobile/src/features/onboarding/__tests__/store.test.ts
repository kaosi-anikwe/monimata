// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PlanTemplate } from "@monimata/shared-types";

import { deviceStorage } from "@/lib/storage/storage";

import { debtLine, noAnswers, toggle } from "../questionnaire";
import {
  editAnswers,
  goBack,
  goTo,
  keepProgress,
  poseForStep,
  replaceWith,
  resetOnboarding,
  restoreProgress,
  returnTo,
  setAnswers,
  setReset,
  setSignUp,
  setTemplate,
  startSignedIn,
  toggleCategory,
  useOnboarding,
} from "../store";

const state = () => useOnboarding.getState();

// Also erases the progress saved on the phone.
beforeEach(resetOnboarding);

const template: PlanTemplate = {
  groups: [{ name: "Bills", categories: [{ name: "Rent", emoji: "🏠" }] }],
};

test("starts at Welcome", () => {
  expect(state()).toMatchObject({ step: "welcome", history: [] });
});

test("moving forward remembers the way back", () => {
  goTo("signIn");
  goTo("forgotEmail");
  expect(state()).toMatchObject({
    step: "forgotEmail",
    history: ["welcome", "signIn"],
    direction: 1,
  });
  expect(goBack()).toBe(true);
  expect(state()).toMatchObject({
    step: "signIn",
    history: ["welcome"],
    direction: -1,
  });
});

test("back at Welcome is left to the system", () => {
  expect(goBack()).toBe(false);
  expect(state().step).toBe("welcome");
});

test("going to the current step changes nothing", () => {
  goTo("intro");
  goTo("intro");
  expect(state().history).toEqual(["welcome"]);
});

test("returning to an earlier step drops the steps after it", () => {
  goTo("signIn");
  goTo("forgotEmail");
  goTo("forgotCode");
  goTo("forgotPassword");
  returnTo("signIn");
  expect(state()).toMatchObject({ step: "signIn", history: ["welcome"] });
  expect(goBack()).toBe(true);
  expect(state().step).toBe("welcome");
});

test("the reset in progress is kept across steps and cleared on reset", () => {
  setReset({ email: "ada@example.com" });
  setReset({ token: "reset-1" });
  expect(state().reset).toEqual({ email: "ada@example.com", token: "reset-1" });
  resetOnboarding();
  expect(state().reset).toEqual({ email: "", token: null });
});

test("every auth step shares the auth pose, so the stage holds still", () => {
  expect(poseForStep.signIn).toBe("auth");
  expect(poseForStep.forgotEmail).toBe("auth");
  expect(poseForStep.forgotCode).toBe("auth");
  expect(poseForStep.forgotPassword).toBe("auth");
});

describe("answers", () => {
  test("a changed answer drops the template; the name doesn't", () => {
    setTemplate(template);
    setAnswers({ firstName: "Ada" });
    expect(state().template).toBe(template);
    setAnswers({ debts: ["car_loan"] });
    expect(state().template).toBeNull();
  });

  test("No debt can't be picked with a debt", () => {
    expect(toggle(["car_loan"], "none", ["none"])).toEqual(["none"]);
    expect(toggle(["none"], "credit_card", ["none"])).toEqual(["credit_card"]);
    expect(toggle(["car_loan", "credit_card"], "car_loan", ["none"])).toEqual([
      "credit_card",
    ]);
  });

  test("Building names the debt it plans for", () => {
    expect(debtLine(["car_loan"])).toBe("Car loan payments");
    expect(debtLine(["car_loan", "credit_card"])).toBe("Debt payments");
    expect(debtLine(["none"])).toBe("Savings goals");
    expect(debtLine([])).toBe("Savings goals");
  });
});

describe("categories turned off on the preview", () => {
  const without = (name: string): PlanTemplate => ({
    groups: template.groups.map((g) => ({
      ...g,
      categories: g.categories.filter((c) => c.name !== name),
    })),
  });

  test("stay off when the plan is built again, unless they went and came back", () => {
    const name = template.groups[0]!.categories[0]!.name;
    setTemplate(template);
    toggleCategory(name);
    setTemplate({ ...template });
    expect(state().leftOut).toEqual([name]);
    setTemplate(without(name));
    setTemplate(template);
    expect(state().leftOut).toEqual([]);
  });
});

describe("progress kept on the phone", () => {
  /** The app closing: memory goes, the phone's storage stays. */
  function relaunch() {
    useOnboarding.setState({
      step: "welcome",
      history: [],
      answers: noAnswers,
      template: null,
      leftOut: [],
      signUp: { email: "", password: "" },
    });
    restoreProgress();
  }

  test("a closed app resumes the questionnaire where it was", () => {
    const stop = keepProgress();
    goTo("intro");
    goTo("firstName");
    setAnswers({ firstName: "Ada" });
    goTo("heardFrom");
    setAnswers({ heardFrom: "tiktok" });
    stop();
    relaunch();
    expect(state()).toMatchObject({
      step: "heardFrom",
      history: ["welcome", "intro", "firstName"],
      answers: { firstName: "Ada", heardFrom: "tiktok" },
    });
  });

  test("the code page comes back as Create account, without the password", () => {
    const stop = keepProgress();
    setTemplate(template);
    toggleCategory(template.groups[0]!.categories[0]!.name);
    goTo("preview");
    goTo("createAccount");
    setSignUp({ email: "ada@example.com", password: "Secret-1!" });
    goTo("verifyEmail");
    stop();
    expect(deviceStorage().getString("onboarding.progress")).not.toContain(
      "Secret-1!",
    );
    relaunch();
    expect(state()).toMatchObject({
      step: "createAccount",
      history: ["welcome", "preview"],
      template,
      leftOut: [template.groups[0]!.categories[0]!.name],
      signUp: { email: "ada@example.com", password: "" },
    });
  });

  test("Sign in isn't resumed; the answers are", () => {
    const stop = keepProgress();
    goTo("firstName");
    setAnswers({ firstName: "Ada" });
    returnTo("welcome");
    goTo("signIn");
    stop();
    relaunch();
    expect(state()).toMatchObject({
      step: "welcome",
      history: [],
      answers: { firstName: "Ada" },
    });
  });

  test("starting over forgets it", () => {
    const stop = keepProgress();
    goTo("firstName");
    setAnswers({ firstName: "Ada" });
    resetOnboarding();
    stop();
    relaunch();
    expect(state()).toMatchObject({ step: "welcome", answers: noAnswers });
  });
});

describe("signed in without a plan", () => {
  test("starts at the first question, with the account's name", () => {
    goTo("signIn");
    startSignedIn("Ada");
    expect(state()).toMatchObject({
      step: "firstName",
      history: [],
      answers: { firstName: "Ada" },
    });
  });

  test("keeps a name the user already gave", () => {
    setAnswers({ firstName: "Adaeze" });
    startSignedIn("Ada");
    expect(state().answers.firstName).toBe("Adaeze");
  });

  test("goes straight to the preview of a plan built on this phone", () => {
    setTemplate(template);
    startSignedIn(null);
    expect(state()).toMatchObject({ step: "preview", history: [] });
  });

  test("editing from the preview keeps a way back through the questions", () => {
    setTemplate(template);
    startSignedIn(null);
    editAnswers();
    expect(state()).toMatchObject({
      step: "household",
      history: ["firstName", "heardFrom", "goals", "socialProof", "letsBuild"],
    });
  });
});

test("Building isn't a step to come back to", () => {
  goTo("fun");
  goTo("building");
  replaceWith("preview");
  expect(goBack()).toBe(true);
  expect(state().step).toBe("fun");
});
