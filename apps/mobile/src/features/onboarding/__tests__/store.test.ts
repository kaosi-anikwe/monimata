import {
  goBack,
  goTo,
  poseForStep,
  resetOnboarding,
  returnTo,
  setReset,
  useOnboarding,
} from "../store";

const state = () => useOnboarding.getState();

beforeEach(resetOnboarding);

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
