import { fireEvent, render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Snackbar } from "../Snackbar";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function show(onHide: () => void, onPress = jest.fn()) {
  return render(
    <ThemeProvider>
      <Snackbar
        message="Assigned ₦20,000.00 to Rent"
        action={{ label: "Undo", onPress }}
        onHide={onHide}
        duration={1000}
      />
    </ThemeProvider>,
  );
}

test("shows the message, and its action hides it", async () => {
  const onHide = jest.fn();
  const onPress = jest.fn();
  await show(onHide, onPress);
  expect(screen.getByText("Assigned ₦20,000.00 to Rent")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onHide).toHaveBeenCalledTimes(1);
});

test("goes once its time is up", async () => {
  const onHide = jest.fn();
  await show(onHide);
  // The screen-reader check resolves first, then the timer starts.
  await Promise.resolve();
  await Promise.resolve();
  jest.advanceTimersByTime(1000);
  expect(onHide).toHaveBeenCalledTimes(1);
});
