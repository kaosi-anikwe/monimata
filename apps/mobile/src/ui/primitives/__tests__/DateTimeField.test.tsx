import { fireEvent, render, screen } from "@testing-library/react-native";

import { DateTimeField } from "../DateTimeField";
import { DateTimeField as AndroidField } from "../DateTimeField.android";

const props = {
  day: "2026-12-24",
  time: "14:52",
  onChangeDay: () => {},
  onChangeTime: () => {},
  testID: "when",
};

test.each([
  ["iOS", DateTimeField],
  ["Android", AndroidField],
])("%s: shows the date and time, and what's wrong", async (_name, Field) => {
  await render(<Field {...props} error="Later than now" />);
  expect(
    screen.getByRole("button", { name: "Date, 24 Dec 2026" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: /^Time, (2:52\s?PM|14:52)$/i }),
  ).toBeTruthy();
  expect(screen.getByText("Later than now")).toBeTruthy();
});

test("iOS: a picker opens under the fields, one at a time", async () => {
  const onChangeTime = jest.fn();
  const onChangeDay = jest.fn();
  await render(
    <DateTimeField
      {...props}
      onChangeDay={onChangeDay}
      onChangeTime={onChangeTime}
    />,
  );
  const pick = (date: Date) =>
    fireEvent(screen.getByTestId("when-picker"), "valueChange", {}, date);
  await fireEvent.press(screen.getByTestId("when-time"));
  await pick(new Date(2026, 0, 1, 9, 5));
  expect(onChangeTime).toHaveBeenCalledWith("09:05");
  await fireEvent.press(screen.getByTestId("when"));
  await pick(new Date(2026, 11, 20));
  expect(onChangeDay).toHaveBeenCalledWith("2026-12-20");
  await fireEvent.press(screen.getByTestId("when"));
  expect(screen.queryByTestId("when-picker")).toBeNull();
});
