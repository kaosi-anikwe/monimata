import { Bank } from "@untitledui/icons/Bank";
import { render, screen } from "@testing-library/react-native";
import { Text as RNText } from "react-native";

import { colorSchemes } from "../../tokens";
import { Avatar, initials } from "../Avatar";
import { Badge } from "../Badge";
import { Card } from "../Card";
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
