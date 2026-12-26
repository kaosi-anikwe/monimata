// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { useSession } from "@/lib/auth/session";
import { ada, createAuthHub, PASSWORD, RESET_CODE } from "@/test/authHub";
import { wipePhone } from "@/test/phone";
import { server, startMswServer } from "@/test/server";
import { ThemeProvider } from "@/ui";

import {
  ForgotCodePage,
  ForgotEmailPage,
  ForgotPasswordPage,
} from "../pages/ForgotPages";
import { SignInPage } from "../pages/SignInPage";
import type { Frame } from "../stage/poses";
import { goTo, resetOnboarding, useOnboarding } from "../store";

startMswServer();

const frame: Frame = { width: 402, height: 874, top: 47, bottom: 34 };

beforeEach(() => {
  wipePhone();
  resetOnboarding();
  server.use(...createAuthHub().handlers);
  useSession.setState({
    status: "signedOut",
    userId: null,
    endedBecause: null,
  });
});

function show(page: React.ReactElement) {
  return render(<ThemeProvider>{page}</ThemeProvider>);
}

const step = () => useOnboarding.getState().step;

describe("Sign in", () => {
  it("checks the fields before asking the hub", async () => {
    await show(<SignInPage frame={frame} />);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter your email.")).toBeTruthy();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
  });

  it("explains a wrong password", async () => {
    await show(<SignInPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Email"), ada.email);
    await fireEvent.changeText(screen.getByLabelText("Password"), "wrong");
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText(/That email and password don't match/),
    ).toBeTruthy();
    expect(useSession.getState().status).toBe("signedOut");
  });

  it("signs in", async () => {
    await show(<SignInPage frame={frame} />);
    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      ` ${ada.email} `,
    );
    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() =>
      expect(useSession.getState()).toMatchObject({
        status: "signedIn",
        userId: ada.id,
      }),
    );
  });

  it("takes the email it was given to Forgot password", async () => {
    goTo("signIn");
    await show(<SignInPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Email"), ada.email);
    await fireEvent.press(
      screen.getByRole("link", { name: "Forgot password?" }),
    );
    expect(step()).toBe("forgotEmail");
    expect(useOnboarding.getState().reset.email).toBe(ada.email);
  });
});

describe("Forgot password", () => {
  it("sends a code, checks it, sets the password and signs in", async () => {
    goTo("signIn");
    goTo("forgotEmail");
    const view = await show(<ForgotEmailPage frame={frame} />);
    await fireEvent.changeText(screen.getByLabelText("Email"), ada.email);
    await fireEvent.press(screen.getByRole("button", { name: "Send code" }));
    await waitFor(() => expect(step()).toBe("forgotCode"));

    await view.rerender(
      <ThemeProvider>
        <ForgotCodePage frame={frame} />
      </ThemeProvider>,
    );
    expect(
      screen.getByText(`We sent a 6-digit code to ${ada.email}.`),
    ).toBeTruthy();
    // A wrong code clears the field and says why.
    await fireEvent.changeText(screen.getByLabelText("Code"), "000000");
    expect(
      await screen.findByText(/That code is wrong or has expired/),
    ).toBeTruthy();
    // The sixth digit sends it, as when the code is autofilled.
    await fireEvent.changeText(screen.getByLabelText("Code"), RESET_CODE);
    await waitFor(() => expect(step()).toBe("forgotPassword"));

    await view.rerender(
      <ThemeProvider>
        <ForgotPasswordPage frame={frame} />
      </ThemeProvider>,
    );
    const save = screen.getByRole("button", { name: "Save and sign in" });
    await fireEvent.changeText(screen.getByLabelText("New password"), "weak");
    expect(save).toBeDisabled();
    expect(
      screen.getByLabelText("At least one number (0-9), not yet"),
    ).toBeTruthy();
    const strong = "Str0ng-pass"; // ggignore
    await fireEvent.changeText(screen.getByLabelText("New password"), strong);
    expect(
      screen.getByLabelText("At least one number (0-9), done"),
    ).toBeTruthy();
    await fireEvent.press(save);
    await waitFor(() =>
      expect(useSession.getState()).toMatchObject({
        status: "signedIn",
        userId: ada.id,
      }),
    );
  });

  it("counts down before a code can be sent again", async () => {
    goTo("forgotCode");
    await show(<ForgotCodePage frame={frame} />);
    expect(screen.getByRole("link", { name: "Resend in 0:30" })).toBeDisabled();
  });
});
