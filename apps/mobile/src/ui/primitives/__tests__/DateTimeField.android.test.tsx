// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";

import { DateTimeField } from "../DateTimeField.android";

const props = {
  day: "2026-12-24",
  time: "14:52",
  onChangeDay: () => {},
  onChangeTime: () => {},
  testID: "when",
};

test("Android: shows the date and time, and what's wrong", async () => {
  await render(<DateTimeField {...props} error="Later than now" />);
  expect(
    screen.getByRole("button", { name: "Date, 24 Dec 2026" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: /^Time, (2:52\s?PM|14:52)$/i }),
  ).toBeTruthy();
  expect(screen.getByText("Later than now")).toBeTruthy();
});
