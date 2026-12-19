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
