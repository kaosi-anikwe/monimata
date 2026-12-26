// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, render, screen } from "@testing-library/react-native";

import { setAmountsHidden } from "@/lib/preferences/amounts";

import { colorSchemes } from "../../tokens";
import { Amount } from "../Amount";

test("formats milliunits in the currency, for sight and screen readers", async () => {
  await render(<Amount amount={18_450_500} currency="NGN" testID="a" />);
  expect(screen.getByText("₦18,450.50")).toBeTruthy();
  expect(screen.getByLabelText("18,450.50 Nigerian Naira")).toBeTruthy();
});

test("signed tone colours inflows only", async () => {
  await render(
    <>
      <Amount amount={5000} currency="NGN" tone="signed" testID="in" />
      <Amount amount={-5000} currency="NGN" tone="signed" testID="out" />
    </>,
  );
  expect(screen.getByTestId("in")).toHaveStyle({
    color: colorSchemes.light.text.positive,
  });
  expect(screen.getByTestId("out")).toHaveStyle({
    color: colorSchemes.light.text.primary,
  });
});

test("hidden amounts hide the digits from sight and screen readers", async () => {
  await render(<Amount amount={12_000_000} currency="NGN" hidden />);
  expect(screen.getByText("₦••••••")).toBeTruthy();
  expect(screen.getByLabelText("Amount hidden")).toBeTruthy();
});

test("the hide-amounts setting hides every amount, and shows them again", async () => {
  await render(<Amount amount={12_000_000} currency="NGN" />);
  expect(screen.getByText("₦12,000.00")).toBeTruthy();
  await act(() => setAmountsHidden(true));
  expect(screen.getByText("₦••••••")).toBeTruthy();
  await act(() => setAmountsHidden(false));
  expect(screen.getByText("₦12,000.00")).toBeTruthy();
});
