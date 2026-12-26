// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Plus } from "@untitledui/icons/Plus";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { colorSchemes } from "../../tokens";
import { Chip } from "../Chip";
import { OptionRow } from "../OptionRow";
import { SegmentedPill } from "../SegmentedPill";
import { Text } from "../Text";

test("chip reports selection and its count", async () => {
  const onPress = jest.fn();
  await render(
    <Chip
      label="Underfunded"
      count={3}
      selected
      role="radio"
      onPress={onPress}
    />,
  );
  const chip = screen.getByRole("radio", { name: "Underfunded, 3" });
  expect(chip).toBeChecked();
  expect(chip).toHaveStyle({ backgroundColor: colorSchemes.light.accent.lime });
  await fireEvent.press(chip);
  expect(onPress).toHaveBeenCalled();
});

test("a tint chip is tinted and outlined in lime when selected", async () => {
  await render(
    <Chip
      label="Owambe & events"
      emoji="🎊"
      selected
      role="checkbox"
      appearance="tint"
      onPress={() => {}}
    />,
  );
  const chip = screen.getByRole("checkbox", { name: "Owambe & events" });
  expect(chip).toBeChecked();
  expect(chip).toHaveStyle({
    backgroundColor: colorSchemes.light.background.brandTint,
    borderColor: colorSchemes.light.border.selected,
  });
});

test("option row shows a mark in place of an emoji", async () => {
  await render(
    <OptionRow
      label="Instagram"
      role="radio"
      leading={<Text testID="mark">IG</Text>}
      selected={false}
      onPress={() => {}}
    />,
  );
  expect(screen.getByRole("radio", { name: "Instagram" })).not.toBeChecked();
  expect(screen.getByTestId("mark")).toBeTruthy();
});

test("option row is a checkbox with a visible check when selected", async () => {
  await render(
    <OptionRow
      label="Stop living paycheck to paycheck"
      emoji="💸"
      selected
      onPress={() => {}}
    />,
  );
  expect(
    screen.getByRole("checkbox", { name: "Stop living paycheck to paycheck" }),
  ).toBeChecked();
});

test("segmented pill selects a tab", async () => {
  const onChange = jest.fn();
  await render(
    <SegmentedPill
      accessibilityLabel="Plan view"
      options={[
        { value: "categories", label: "Categories" },
        { value: "spotlight", label: "Spotlight" },
      ]}
      value="categories"
      onChange={onChange}
    />,
  );
  expect(screen.getByRole("tab", { name: "Categories" })).toBeSelected();
  await fireEvent.press(screen.getByRole("tab", { name: "Categories" }));
  expect(onChange).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("tab", { name: "Spotlight" }));
  expect(onChange).toHaveBeenCalledWith("spotlight");
});

test("segmented pill hides the indicator's copy of the labels", async () => {
  await render(
    <SegmentedPill
      accessibilityLabel="Transaction type"
      options={[
        { value: "outflow", label: "Outflow" },
        { value: "incoming", label: "Incoming" },
      ]}
      value="outflow"
      onChange={() => {}}
    />,
  );
  expect(screen.getAllByText("Outflow")).toHaveLength(1);
  expect(
    screen.getAllByText("Outflow", { includeHiddenElements: true }),
  ).toHaveLength(2);
});

test("a filter chip shows its count in a badge", async () => {
  await render(
    <Chip
      label="Snoozed"
      icon={Plus}
      count={1}
      selected={false}
      role="radio"
      onPress={() => {}}
      testID="chip"
    />,
  );
  expect(screen.getByRole("radio", { name: "Snoozed, 1" })).toBeTruthy();
  expect(screen.getByText("1")).toBeTruthy();
});

test("an option row can say more under its label", async () => {
  await render(
    <OptionRow
      role="radio"
      label="Refill up to ₦250,000"
      description="Top up only what you spent"
      selected
      onPress={() => {}}
    />,
  );
  expect(
    screen.getByRole("radio", {
      name: "Refill up to ₦250,000, Top up only what you spent",
    }),
  ).toBeChecked();
  expect(screen.getByText("Top up only what you spent")).toBeTruthy();
});
