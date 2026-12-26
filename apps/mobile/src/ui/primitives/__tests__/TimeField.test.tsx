// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";

import { TimeField } from "../TimeField";
import { dateToTime, formatTime, timeToDate } from "../TimeField.types";

test("times go to dates and back on the 24-hour clock", () => {
  const date = timeToDate("22:05");
  expect(date.getHours()).toBe(22);
  expect(date.getMinutes()).toBe(5);
  expect(dateToTime(date)).toBe("22:05");
  expect(dateToTime(timeToDate("07:00"))).toBe("07:00");
});

test("shows the time in the phone's style", () => {
  expect(formatTime("22:00")).toMatch(/^(10:00\s?PM|22:00)$/i);
});

test("renders the native picker", async () => {
  await render(
    <TimeField
      value="22:00"
      onChange={() => {}}
      accessibilityLabel="Quiet hours start"
      testID="time"
    />,
  );
  expect(screen.getByTestId("time")).toBeTruthy();
});
