// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { Switch } from "../../primitives/Switch";
import { Text } from "../../primitives/Text";
import { ChoiceMenu } from "../ChoiceMenu";
import { SettingRow } from "../SettingRow";
import { SwipeToDismiss } from "../SwipeToDismiss";

test("a setting row shows its title and description beside its control", async () => {
  await render(
    <SettingRow
      title="Updates"
      description="Bank alerts and statements."
      control={
        <Switch value onValueChange={() => {}} accessibilityLabel="Updates" />
      }
    />,
  );
  expect(screen.getByText("Updates")).toBeTruthy();
  expect(screen.getByText("Bank alerts and statements.")).toBeTruthy();
  expect(screen.getByLabelText("Updates")).toBeTruthy();
});

const VOICES = [
  { value: "pidgin", label: "Pidgin" },
  { value: "formal", label: "English" },
] as const;

function Voice() {
  const [value, setValue] = useState<"pidgin" | "formal">("pidgin");
  return (
    <ChoiceMenu
      value={value}
      options={VOICES}
      onChange={setValue}
      accessibilityLabel="Voice"
    />
  );
}

test("a choice menu shows the chosen option and checks it in the menu", async () => {
  await render(<Voice />);
  expect(screen.getByLabelText("Voice, Pidgin")).toBeTruthy();
  expect(
    screen.getByRole("menuitem", { name: "Pidgin" }).props.accessibilityState,
  ).toEqual({ checked: true });
  await fireEvent.press(screen.getByRole("menuitem", { name: "English" }));
  expect(screen.getByLabelText("Voice, English")).toBeTruthy();
  expect(
    screen.getByRole("menuitem", { name: "English" }).props.accessibilityState,
  ).toEqual({ checked: true });
});

test("picking the chosen option again changes nothing", async () => {
  const onChange = jest.fn();
  await render(
    <ChoiceMenu
      value="pidgin"
      options={VOICES}
      onChange={onChange}
      accessibilityLabel="Voice"
    />,
  );
  await fireEvent.press(screen.getByRole("menuitem", { name: "Pidgin" }));
  expect(onChange).not.toHaveBeenCalled();
});

test("swipe to dismiss offers the swipe as a screen-reader action", async () => {
  const onDismiss = jest.fn();
  await render(
    <GestureHandlerRootView>
      <SwipeToDismiss onDismiss={onDismiss} testID="row">
        <Text>Food don almost finish</Text>
      </SwipeToDismiss>
    </GestureHandlerRootView>,
  );
  const row = screen.getByTestId("row");
  expect(row.props.accessibilityActions).toEqual([
    { name: "dismiss", label: "Dismiss" },
  ]);
  await fireEvent(row, "accessibilityAction", {
    nativeEvent: { actionName: "dismiss" },
  });
  expect(onDismiss).toHaveBeenCalledTimes(1);
  // Once gone, it can't be dismissed twice.
  await fireEvent(row, "accessibilityAction", {
    nativeEvent: { actionName: "dismiss" },
  });
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

test("a setting row can start with an icon", async () => {
  await render(
    <SettingRow
      title="Appearance"
      leading={<Text>icon</Text>}
      control={null}
    />,
  );
  expect(screen.getByText("icon")).toBeTruthy();
});
