// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Plus } from "@untitledui/icons/Plus";
import {
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react-native";
import { Dimensions, StyleSheet, type ViewProps } from "react-native";
import * as SafeArea from "react-native-safe-area-context";
import { useState } from "react";

import { resetRouter, router } from "@/test/router";

import { Amount } from "../../primitives/Amount";
import { Button } from "../../primitives/Button";
import { Text } from "../../primitives/Text";
import { radius, space } from "../../tokens";
import { AvatarStack } from "../AvatarStack";
import { ChipGroup } from "../ChipGroup";
import { EmptyState } from "../EmptyState";
import { ListGroup } from "../ListGroup";
import { ListRow } from "../ListRow";
import { Menu } from "../Menu";
import { SettingRow } from "../SettingRow";
import { Sheet, SheetEnd } from "../Sheet";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

beforeEach(resetRouter);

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
  // No label of its own, which would leave the balance out: the platform
  // reads all the row holds.
  const row = screen.getByRole("button", { name: /GTBank Current/ });
  expect(row.props.accessibilityLabel).toBeUndefined();
  expect(row).toHaveTextContent(/3 uncleared.*₦842,300\.00/);
  await fireEvent.press(row);
  expect(onPress).toHaveBeenCalled();
  expect(screen.getByText("₦842,300.00")).toBeTruthy();
});

test("a row that leaves the app says so, and keeps its icon beside the text", async () => {
  await render(
    <ListRow
      title="Usage and cost"
      accessory="external"
      accessibilityHint="Opens in your browser"
      onPress={() => {}}
      testID="row"
    />,
  );
  const row = screen.getByTestId("row");
  expect(row.props.accessibilityHint).toBe("Opens in your browser");
  expect(row.children).toHaveLength(2);
});

test("a group's rows are containers that follow their place and choice", async () => {
  const styleOf = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id).props.style);
  await render(
    <ListGroup>
      <ListRow title="Never" testID="never" onPress={() => {}} />
      {null}
      <ListRow
        title="Every week"
        accessory="check"
        testID="week"
        onPress={() => {}}
      />
      <SettingRow title="Ends" control={<Text>Never</Text>} testID="ends" />
    </ListGroup>,
  );
  expect(styleOf("never")).toMatchObject({
    minHeight: 56,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.xs,
  });
  // The chosen one stands out: tinted, with wide corners all round.
  expect(styleOf("week")).toMatchObject({
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
  });
  expect(styleOf("week").backgroundColor).not.toBe(
    styleOf("never").backgroundColor,
  );
  expect(screen.getByTestId("week")).toBeSelected();
  expect(styleOf("ends")).toMatchObject({
    borderTopLeftRadius: radius.xs,
    borderBottomLeftRadius: radius.lg,
  });
});

test("a list on a sheet is plain: hairlines, no containers, a check alone", async () => {
  const styleOf = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id).props.style);
  const lineOf = (id: string) =>
    StyleSheet.flatten(
      (
        screen.getByTestId(id).children.at(-1) as ReturnType<
          typeof screen.getByTestId
        >
      ).props.style,
    ).borderTopWidth;
  await render(
    <Sheet isPresented onDismiss={() => {}}>
      <ListGroup>
        <ListRow title="Salary" testID="first" onPress={() => {}} />
        <ListRow title="Cash" accessory="check" testID="chosen" />
        <SettingRow title="Ends" control={<Text>Never</Text>} testID="last" />
      </ListGroup>
    </Sheet>,
  );
  for (const id of ["first", "chosen", "last"]) {
    expect(styleOf(id).backgroundColor).toBeUndefined();
    expect(styleOf(id).borderTopLeftRadius).toBeUndefined();
  }
  expect([lineOf("first"), lineOf("chosen"), lineOf("last")]).toEqual([
    undefined,
    1,
    1,
  ]);
});

test("a plain group is one off a sheet too", async () => {
  await render(
    <ListGroup plain>
      <ListRow title="Salary" testID="row" />
    </ListGroup>,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId("row").props.style).backgroundColor,
  ).toBeUndefined();
});

test("a row outside a group has no surface of its own", async () => {
  await render(<ListRow title="Carried over" testID="plain" />);
  const { backgroundColor } = StyleSheet.flatten(
    screen.getByTestId("plain").props.style,
  );
  expect(backgroundColor).toBeUndefined();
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

test("a sheet closes when another screen opens over its own", async () => {
  const onDismiss = jest.fn();
  const sheet = () => (
    <Sheet isPresented onDismiss={onDismiss} title="Choose a receipt" />
  );
  // Open from the start, before its screen has come up.
  router.focused = false;
  const view = await render(sheet());
  router.focused = true;
  await view.rerender(sheet());
  expect(onDismiss).not.toHaveBeenCalled();

  router.focused = false;
  await view.rerender(sheet());
  expect(onDismiss).toHaveBeenCalledTimes(1);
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

type Instance = ReturnType<typeof screen.getByText>;

/** The nearest element holding both texts: the row, or its text column. */
function commonParent(a: Instance, b: Instance) {
  for (let node = a.parent; node; node = node.parent) {
    if (within(node).queryByText(b.props.children) !== null) return node;
  }
  return null;
}

test.each([
  [1, "row"],
  [2, undefined],
])(
  "at font scale %d a row's value sits beside or under its title",
  async (fontScale, holder) => {
    const dims = jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
    try {
      await render(
        <ListRow
          title="Electricity"
          trailing={<Amount amount={22_000_000} currency="NGN" />}
          testID="row"
        />,
      );
      const shared = commonParent(
        screen.getByText("₦22,000.00"),
        screen.getByText("Electricity"),
      );
      expect(shared?.props.testID).toBe(holder);
    } finally {
      dims.mockRestore();
    }
  },
);

test("a tall sheet's list runs to the edge and ends clear of the home indicator", async () => {
  jest
    .spyOn(SafeArea, "useSafeAreaInsets")
    .mockReturnValue({ top: 47, bottom: 34, left: 0, right: 0 });
  const sheet = (footer?: string) => (
    <Sheet
      isPresented
      onDismiss={() => {}}
      size="tall"
      footer={footer ? <Text>{footer}</Text> : undefined}
      testID="sheet"
    >
      <SheetEnd />
    </Sheet>
  );
  const content = () =>
    StyleSheet.flatten(
      (screen.getByTestId("sheet").children[0] as { props: ViewProps }).props
        .style,
    );
  const end = () =>
    StyleSheet.flatten(screen.getByTestId("sheet-end").props.style).height;

  const view = await render(sheet());
  // Pinned, not flex: 1, or a long list wouldn't scroll on iOS.
  expect(content()).toMatchObject({
    position: "absolute",
    top: 0,
    bottom: -34,
  });
  expect(end()).toBe(34 + space[6]);

  // A footer has the bottom to itself.
  await view.rerender(sheet("Save"));
  expect(content()).toMatchObject({ position: "absolute", bottom: 0 });
  expect(end()).toBe(space[6]);
  jest.restoreAllMocks();
});
