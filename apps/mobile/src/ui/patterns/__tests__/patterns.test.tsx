import { Plus } from "@untitledui/icons/Plus";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { Amount } from "../../primitives/Amount";
import { Button } from "../../primitives/Button";
import { Text } from "../../primitives/Text";
import { AvatarStack } from "../AvatarStack";
import { ChipGroup } from "../ChipGroup";
import { EmptyState } from "../EmptyState";
import { ListGroup } from "../ListGroup";
import { ListRow } from "../ListRow";
import { Menu } from "../Menu";
import { Sheet } from "../Sheet";

const options = [
  { value: "rent", label: "Rent", emoji: "🏠" },
  { value: "food", label: "Food", emoji: "🍲" },
] as const;

function Multi() {
  const [value, setValue] = useState<("rent" | "food")[]>(["rent"]);
  return (
    <ChipGroup
      multiple
      label="Bills"
      options={options}
      value={value}
      onChange={setValue}
    />
  );
}

test("multi-select chip group toggles values", async () => {
  await render(<Multi />);
  const rent = screen.getByRole("checkbox", { name: "Rent" });
  expect(rent).toBeChecked();
  await fireEvent.press(rent);
  expect(screen.getByRole("checkbox", { name: "Rent" })).not.toBeChecked();
  await fireEvent.press(screen.getByRole("checkbox", { name: "Food" }));
  expect(screen.getByRole("checkbox", { name: "Food" })).toBeChecked();
});

test("single-select chip group reports the picked value", async () => {
  const onChange = jest.fn();
  await render(
    <ChipGroup
      accessibilityLabel="Duration"
      options={options}
      value={null}
      onChange={onChange}
    />,
  );
  await fireEvent.press(screen.getByRole("radio", { name: "Food" }));
  expect(onChange).toHaveBeenCalledWith("food");
});

test("list group separates rows and pressable rows read as one button", async () => {
  const onPress = jest.fn();
  await render(
    <ListGroup title="Cash">
      <ListRow
        title="GTBank Current"
        subtitle="3 uncleared"
        trailing={<Amount amount={842300000} currency="NGN" />}
        accessory="chevron"
        onPress={onPress}
      />
      <ListRow title="Cash wallet" subtitle="Cash" />
    </ListGroup>,
  );
  expect(screen.getByRole("header", { name: "Cash" })).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "GTBank Current, 3 uncleared" }),
  );
  expect(onPress).toHaveBeenCalled();
  expect(screen.getByText("₦842,300.00")).toBeTruthy();
});

test("avatar stack collapses extra members", async () => {
  await render(
    <AvatarStack
      people={[
        { name: "Ada Obi" },
        { name: "Bayo Lawal" },
        { name: "Chidi Eze" },
        { name: "Dami Ade" },
      ]}
    />,
  );
  expect(
    screen.getByRole("image", {
      name: "4 members: Ada Obi, Bayo Lawal, Chidi Eze, Dami Ade",
    }),
  ).toBeTruthy();
  expect(screen.getByText("+1", { includeHiddenElements: true })).toBeTruthy();
});

test("empty state shows its action", async () => {
  const onPress = jest.fn();
  await render(
    <EmptyState
      title="Start working with real numbers"
      body="Add spending accounts"
      action={{ label: "Add account", icon: Plus, onPress }}
    />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Add account" }));
  expect(onPress).toHaveBeenCalled();
});

test("a sheet shows its title, body and footer only while presented", async () => {
  const onDismiss = jest.fn();
  const view = await render(
    <Sheet
      isPresented={false}
      onDismiss={onDismiss}
      title="Cover overspending"
      subtitle="Move money from another category"
      footer={<Button label="Cover ₦4,200.00" onPress={onDismiss} />}
    >
      <Text>Food</Text>
    </Sheet>,
  );
  expect(screen.queryByText("Cover overspending")).toBeNull();

  await view.rerender(
    <Sheet
      isPresented
      onDismiss={onDismiss}
      title="Cover overspending"
      subtitle="Move money from another category"
      footer={<Button label="Cover ₦4,200.00" onPress={onDismiss} />}
    >
      <Text>Food</Text>
    </Sheet>,
  );
  expect(
    screen.getByRole("header", { name: "Cover overspending" }),
  ).toBeTruthy();
  expect(screen.getByText("Food")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Cover ₦4,200.00" }),
  );
  expect(onDismiss).toHaveBeenCalled();
});

test("menu: a labelled trigger, and the picked item's id", async () => {
  const onSelect = jest.fn();
  await render(
    <Menu
      accessibilityLabel="Plan options"
      sections={[
        { items: [{ id: "bars", title: "Show as bars" }] },
        { items: [{ id: "rings", title: "Rings", checked: true }] },
      ]}
      onSelect={onSelect}
    />,
  );
  expect(screen.getByRole("button", { name: "Plan options" })).toBeTruthy();
  expect(
    screen.getByRole("menuitem", { name: "Rings" }).props.accessibilityState,
  ).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByRole("menuitem", { name: "Show as bars" }));
  expect(onSelect).toHaveBeenCalledWith("bars");
});
