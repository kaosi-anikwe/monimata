// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "@/ui";

import { BankLogo } from "../components/BankLogo";

const show = (logoUrl: string | null) =>
  render(
    <ThemeProvider>
      <BankLogo logoUrl={logoUrl} institution="First Bank" />
    </ThemeProvider>,
  );
const hidden = { includeHiddenElements: true };

test("a bank's logo comes from the API", async () => {
  await show("/banks/firstbank/logo?v=1");
  expect(screen.getByTestId("bank-logo", hidden)).toBeTruthy();
  expect(screen.queryByText("FB", hidden)).toBeNull();
});

test("its letters stand in when there's no logo", async () => {
  await show(null);
  expect(screen.getByText("FB", hidden)).toBeTruthy();
});

test("its letters stand in when the logo can't load", async () => {
  await show("/banks/firstbank/logo?v=1");
  await fireEvent(screen.getByTestId("bank-logo", hidden), "error", {
    nativeEvent: { error: "offline" },
  });
  expect(screen.getByText("FB", hidden)).toBeTruthy();
});
