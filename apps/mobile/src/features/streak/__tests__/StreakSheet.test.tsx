// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The Streak sheet: the number, the week, the best one and the rules. */
import { fireEvent, render, screen } from "@testing-library/react-native";

import { streak } from "@/test/streak";
import { ThemeProvider } from "@/ui";

import { StreakFinish } from "../components/StreakFinish";
import { StreakSheet } from "../components/StreakSheet";
import { inWords, weekInWords } from "../words";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

const onDismiss = jest.fn();
const show = (s: ReturnType<typeof streak>, celebrates = false) =>
  render(
    <ThemeProvider>
      <StreakSheet
        streak={s}
        celebrates={celebrates}
        isPresented
        onDismiss={onDismiss}
      />
    </ThemeProvider>,
  );

test("shows the number, this week and the best one", async () => {
  await show(streak(12, { best: 20 }));
  expect(screen.getByText("12-day streak")).toBeTruthy();
  expect(screen.getByText("20 days")).toBeTruthy();
  expect(screen.getByText("Used on Wednesday")).toBeTruthy();
  expect(screen.getByTestId("streak-week").props.accessibilityLabel).toBe(
    "This week: Monday, counted. Tuesday, nothing to review. Wednesday, free day. Thursday, counted. Friday, counted.",
  );
  expect(
    screen.getByText(/Review, add or edit a transaction each day/),
  ).toBeTruthy();
  fireEvent.press(screen.getByText("Done"));
  expect(onDismiss).toHaveBeenCalled();
});

test("the first one has nothing to compare with yet", async () => {
  await show(streak(1, {}, [null, null, null, null, "reviewed"]), true);
  expect(screen.getByText("Your streak starts today")).toBeTruthy();
  expect(screen.queryByText("Best streak")).toBeNull();
  expect(screen.getByText("Got it")).toBeTruthy();
});

test("without one, it says how to start", async () => {
  await show(streak(0, { best: 0 }, []));
  expect(screen.getByText("No streak yet")).toBeTruthy();
  expect(screen.getByTestId("streak-week").props.accessibilityLabel).toBe(
    "This week: Today, not counted yet.",
  );
});

test("the words for each kind of day", () => {
  expect(inWords(streak(1))).toBe("Your streak starts today");
  // The next morning, before today counts.
  expect(inWords(streak(1, { reviewed_today: false }))).toBe("1-day streak");
  expect(inWords(streak(30))).toBe("30 days strong");
  // The next morning, before today's review.
  expect(inWords(streak(30, { reviewed_today: false }))).toBe("30-day streak");
  expect(
    weekInWords(streak(3, {}, ["quiet", "missed", null, null, null])),
  ).toBe(
    "This week: Monday, nothing to review. Tuesday, missed. Today, not counted yet.",
  );
});

describe("Finishing", () => {
  const finish = (s: ReturnType<typeof streak>) =>
    render(
      <ThemeProvider>
        <StreakFinish streak={s} earned />
      </ThemeProvider>,
    );

  test("an ordinary day", async () => {
    await finish(streak(12));
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("day streak")).toBeTruthy();
    expect(screen.getByText("You're all caught up.")).toBeTruthy();
  });

  test("a milestone has words of its own", async () => {
    await finish(streak(30));
    expect(screen.getByText("days strong")).toBeTruthy();
    expect(
      screen.getByText("A month of knowing where your money goes."),
    ).toBeTruthy();
  });
});
