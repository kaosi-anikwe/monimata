// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Calendar } from "@untitledui/icons/Calendar";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { SearchField } from "../SearchField";
import { SelectField, TextField } from "../TextField";

test("text field is labelled and reports changes", async () => {
  const onChangeText = jest.fn();
  await render(
    <TextField label="Email" value="" onChangeText={onChangeText} />,
  );
  await fireEvent.changeText(screen.getByLabelText("Email"), "ada@example.com");
  expect(onChangeText).toHaveBeenCalledWith("ada@example.com");
});

test("secure field toggles visibility", async () => {
  await render(
    <TextField
      label="Password"
      value="secret"
      onChangeText={() => {}}
      secure
    />,
  );
  expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  await fireEvent.press(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
  expect(screen.getByRole("button", { name: "Hide password" })).toBeTruthy();
});

test("shows the error message", async () => {
  await render(<TextField label="Email" error="Enter a valid email" />);
  expect(screen.getByText("Enter a valid email")).toBeTruthy();
});

test("the error line appears and collapses as the error changes", async () => {
  const { rerender } = await render(<TextField label="Email" />);
  expect(screen.queryByText("Enter a valid email")).toBeNull();
  await rerender(<TextField label="Email" error="Enter a valid email" />);
  expect(screen.getByText("Enter a valid email")).toBeTruthy();
  await rerender(<TextField label="Email" />);
  expect(screen.queryByText("Enter a valid email")).toBeNull();
});

test("select field announces its label and value and opens on press", async () => {
  const onPress = jest.fn();
  await render(
    <>
      <SelectField
        label="Date"
        value="Today"
        icon={Calendar}
        onPress={onPress}
      />
      <SelectField
        label="Category"
        placeholder="Choose a category"
        onPress={() => {}}
      />
    </>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Date, Today" }));
  expect(onPress).toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Category, Choose a category" }),
  ).toBeTruthy();
});

test("search field clears its value", async () => {
  const onChangeText = jest.fn();
  await render(
    <SearchField
      value="Shop"
      onChangeText={onChangeText}
      placeholder="Search payees"
    />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Clear search" }));
  expect(onChangeText).toHaveBeenCalledWith("");
});
