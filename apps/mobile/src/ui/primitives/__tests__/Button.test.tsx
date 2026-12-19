import { Plus } from "@untitledui/icons/Plus";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { Button } from "../Button";
import { IconButton } from "../IconButton";

test("calls onPress and exposes a button role with its label", async () => {
  const onPress = jest.fn();
  await render(<Button label="Create account" onPress={onPress} />);
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
  expect(onPress).toHaveBeenCalledTimes(1);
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
  expect(screen.queryByText("Saving")).toBeNull();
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
