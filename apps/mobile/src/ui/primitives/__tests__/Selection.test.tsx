import { fireEvent, render, screen } from "@testing-library/react-native";

import { colorSchemes } from "../../tokens";
import { Chip } from "../Chip";
import { OptionRow } from "../OptionRow";
import { SegmentedPill } from "../SegmentedPill";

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
