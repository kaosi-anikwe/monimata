// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Bank } from "@untitledui/icons/Bank";
import { render, screen } from "@testing-library/react-native";
import { Text as RNText } from "react-native";

import { colorSchemes } from "../../tokens";
import { Avatar, initials } from "../Avatar";
import { Badge } from "../Badge";
import { Card } from "../Card";
import { Emoji } from "../Emoji";
import { FundingBar } from "../FundingBar";
import { IconTile } from "../IconTile";
import { ProgressBar } from "../ProgressBar";
import { ProgressRing } from "../ProgressRing";

test("progress bar clamps and announces its percentage", async () => {
  await render(
    <>
      <ProgressBar value={0.384} accessibilityLabel="Car loan" />
      <ProgressBar value={4} accessibilityLabel="Overfunded" />
      <ProgressBar value={Number.NaN} accessibilityLabel="Unknown" />
    </>,
  );
  expect(
    screen.getByRole("progressbar", { name: "Car loan" }),
  ).toHaveAccessibilityValue({ now: 38 });
  expect(
    screen.getByRole("progressbar", { name: "Overfunded" }),
  ).toHaveAccessibilityValue({ now: 100 });
  expect(
    screen.getByRole("progressbar", { name: "Unknown" }),
  ).toHaveAccessibilityValue({ now: 0 });
});

test("progress ring wraps its centre content", async () => {
  await render(
    <ProgressRing value={0.5} accessibilityLabel="Rent, half funded">
      <RNText>🏠</RNText>
    </ProgressRing>,
  );
  expect(
    screen.getByRole("progressbar", { name: "Rent, half funded" }),
  ).toHaveAccessibilityValue({ now: 50 });
  expect(screen.getByText("🏠")).toBeTruthy();
});

test("an emoji fills its box, keeps its size and stays out of the way of screen readers", async () => {
  await render(<Emoji emoji="🏠" box={36} />);
  const emoji = screen.getByText("🏠");
  expect(emoji).toHaveStyle({
    width: 36,
    height: 36,
    lineHeight: 36,
    fontSize: 16,
  });
  expect(emoji.props.allowFontScaling).toBe(false);
  expect(emoji.props.importantForAccessibility).toBe("no");
});

test("funding bar announces how much of the month is funded", async () => {
  await render(
    <>
      <FundingBar
        spent={30}
        available={20}
        needed={50}
        accessibilityLabel="Electricity"
      />
      <FundingBar
        spent={10}
        available={0}
        overspent={4}
        tone="danger"
        accessibilityLabel="Internet"
      />
      <FundingBar spent={0} available={0} accessibilityLabel="Unassigned" />
    </>,
  );
  expect(
    screen.getByRole("progressbar", { name: "Electricity" }),
  ).toHaveAccessibilityValue({ now: 50 });
  expect(
    screen.getByRole("progressbar", { name: "Internet" }),
  ).toHaveAccessibilityValue({ now: 71 });
  expect(
    screen.getByRole("progressbar", { name: "Unassigned" }),
  ).toHaveAccessibilityValue({ now: 0 });
});

test("avatar falls back to initials", async () => {
  expect(initials("Adaeze  Okafor-Nwosu")).toBe("AO");
  expect(initials("ada")).toBe("A");
  expect(initials("Alex Smith", 1)).toBe("A");
  await render(<Avatar name="Alex Smith" />);
  expect(screen.getByRole("image", { name: "Alex Smith" })).toBeTruthy();
  expect(screen.getByText("AS")).toBeTruthy();
});

test("badge, card and icon tile render their content", async () => {
  await render(
    <Card variant="filled" testID="card">
      <Badge label="40" tone="positive" />
      <IconTile icon={Bank} />
      <IconTile icon="🛒" />
    </Card>,
  );
  expect(screen.getByTestId("card")).toHaveStyle({
    backgroundColor: colorSchemes.light.background.subtle,
  });
  expect(screen.getByText("40")).toHaveStyle({
    color: colorSchemes.light.text.positive,
  });
  expect(screen.getByText("🛒", { includeHiddenElements: true })).toBeTruthy();
});

test("a bar beside its own numbers isn't another stop for screen readers", async () => {
  await render(<ProgressBar value={0.4} accessibilityLabel="" />);
  expect(screen.queryByRole("progressbar")).toBeNull();
});
