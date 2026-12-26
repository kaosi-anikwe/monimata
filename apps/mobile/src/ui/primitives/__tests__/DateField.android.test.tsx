// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";

import { DateField } from "../DateField.android";

test.each([["Android", DateField]])(
  "%s: shows the date, or its placeholder",
  async (_platform, Field) => {
    const { rerender } = await render(
      <Field
        label="Needed by"
        value={null}
        onChange={() => {}}
        placeholder="End of the period"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Needed by, End of the period" }),
    ).toBeTruthy();
    await rerender(
      <Field label="Needed by" value="2027-03-20" onChange={() => {}} />,
    );
    expect(screen.getByText("20 March 2027")).toBeTruthy();
  },
);

test.each([["Android", DateField]])(
  "%s: an optional date can be cleared",
  async (_platform, Field) => {
    const onChange = jest.fn();
    await render(
      <Field
        label="Needed by"
        value="2027-03-20"
        onChange={onChange}
        optional
        testID="date"
      />,
    );
    await fireEvent.press(screen.getByTestId("date-clear"));
    expect(onChange).toHaveBeenCalledWith(null);
  },
);

test("a required date has no Clear", async () => {
  await render(
    <DateField
      label="Needed by"
      value="2027-03-20"
      onChange={() => {}}
      testID="date"
    />,
  );
  expect(screen.queryByTestId("date-clear")).toBeNull();
});
