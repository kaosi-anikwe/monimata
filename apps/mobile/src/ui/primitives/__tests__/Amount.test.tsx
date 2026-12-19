import { render, screen } from "@testing-library/react-native";

import { colorSchemes } from "../../tokens";
import { Amount, formatNaira, spokenNaira } from "../Amount";

test.each([
  [0, {}, "₦0.00"],
  [1845050, {}, "₦18,450.50"],
  [-240000000, {}, "\u2212₦2,400,000.00"],
  [1200000, { decimals: false }, "₦12,000"],
  [3500000, { sign: "always" as const }, "+₦35,000.00"],
  [-5, {}, "\u2212₦0.05"],
])("formatNaira(%p, %p) is %p", (kobo, options, expected) => {
  expect(formatNaira(kobo, options)).toBe(expected);
});

test("spoken form reads the sign and kobo", () => {
  expect(spokenNaira(-1845050)).toBe("minus 18,450 naira 50 kobo");
  expect(spokenNaira(100000000)).toBe("1,000,000 naira");
});

test("signed tone colours inflows only", async () => {
  await render(
    <>
      <Amount kobo={500} tone="signed" testID="in" />
      <Amount kobo={-500} tone="signed" testID="out" />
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
  await render(<Amount kobo={1200000} hidden />);
  expect(screen.getByText("₦••••••")).toBeTruthy();
  expect(screen.getByLabelText("Amount hidden")).toBeTruthy();
});
