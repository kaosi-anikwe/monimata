// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Plus } from "@untitledui/icons/Plus";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { StyleSheet, Text } from "react-native";

import { colorSchemes } from "../../tokens";
import { Button } from "../Button";
import { IconButton } from "../IconButton";

test("calls onPress and exposes a button role with its label", async () => {
  const onPress = jest.fn();
  await render(<Button label="Create account" onPress={onPress} />);
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("a provider button shows its leading mark, and grows rather than truncating", async () => {
  await render(
    <Button
      label="Continue with Google"
      size="provider"
      leading={<Text testID="mark">G</Text>}
      onPress={() => {}}
    />,
  );
  const button = screen.getByRole("button", { name: "Continue with Google" });
  expect(screen.getByTestId("mark")).toBeTruthy();
  // A minimum height, so a label wrapped at large text sizes still fits.
  expect(button).toHaveStyle({ minHeight: 44 });
  expect(screen.getByText("Continue with Google").props.numberOfLines).toBe(2);
});

test("does not fire while disabled or loading, and reports busy", async () => {
  const onPress = jest.fn();
  await render(
    <>
      <Button label="Save" disabled onPress={onPress} />
      <Button
        label="Saving"
        loading
        onPress={onPress}
        icon={Plus}
        size="xs"
        variant="secondary"
      />
    </>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  await fireEvent.press(screen.getByRole("button", { name: "Saving" }));
  expect(onPress).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Saving" })).toBeBusy();
  // The label stays laid out (so the button keeps its width) but is hidden
  // from screen readers, which hear the button's own label.
  expect(screen.queryByText("Saving")).toBeNull();
  expect(
    screen.getByText("Saving", { includeHiddenElements: true }),
  ).toBeTruthy();
});

test("dims when disabled but not while loading", async () => {
  await render(
    <>
      <Button label="Save" disabled />
      <Button label="Saving" loading />
    </>,
  );
  expect(screen.getByRole("button", { name: "Save" })).toHaveStyle({
    opacity: 0.4,
  });
  expect(screen.getByRole("button", { name: "Saving" })).toHaveStyle({
    opacity: 1,
  });
});

test("icon button needs and exposes an accessibility label", async () => {
  const onPress = jest.fn();
  await render(
    <IconButton
      icon={Plus}
      accessibilityLabel="Notifications"
      onPress={onPress}
    />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
  expect(onPress).toHaveBeenCalled();
});

test("shows a tick once done, and takes no more presses", async () => {
  const onPress = jest.fn();
  await render(<Button label="Sign in" done onPress={onPress} />);
  const button = screen.getByRole("button", { name: "Sign in" });
  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
  // Not busy: it went through.
  expect(button).not.toBeBusy();
  expect(screen.queryByText("Sign in")).toBeNull();
});

test("an icon button's dot shows only while set", async () => {
  const { rerender } = await render(
    <IconButton icon={Plus} accessibilityLabel="Nudges" testID="bell" />,
  );
  const opacity = () =>
    StyleSheet.flatten(screen.getByTestId("bell-dot").props.style).opacity;
  expect(opacity()).toBe(0);
  await rerender(
    <IconButton
      icon={Plus}
      accessibilityLabel="Nudges, 2 unread"
      dot
      ringKey={1}
      testID="bell"
    />,
  );
  expect(opacity()).toBe(1);
  expect(screen.getByRole("button", { name: "Nudges, 2 unread" })).toBeTruthy();
});

test("a danger button reads in red", async () => {
  await render(<Button label="Delete group" variant="danger" />);
  expect(screen.getByText("Delete group")).toHaveStyle({
    color: colorSchemes.light.text.danger,
  });
});
