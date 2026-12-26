// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { colorSchemes } from "../../tokens";
import { headerActions } from "../headerActions";

const colors = colorSchemes.light;

test("iOS: native bar items with our icons, left to right", () => {
  const onPress = jest.fn();
  const onSelect = jest.fn();
  const items = headerActions(colors, [
    { icon: "plus", accessibilityLabel: "Add", onPress, testID: "add" },
    {
      accessibilityLabel: "Options",
      sections: [
        {
          items: [
            { id: "split", title: "Split" },
            { id: "delete", title: "Delete", destructive: true },
          ],
        },
      ],
      onSelect,
      testID: "menu",
    },
  ]).unstable_headerRightItems?.();

  expect(items).toMatchObject([
    {
      type: "button",
      accessibilityLabel: "Add",
      identifier: "add",
      icon: { type: "image", tinted: true },
      tintColor: colors.text.primary,
    },
    {
      type: "menu",
      accessibilityLabel: "Options",
      menu: {
        items: [
          { type: "action", label: "Split" },
          { type: "action", label: "Delete", destructive: true },
        ],
      },
    },
  ]);
  const [add, menu] = items ?? [];
  if (add?.type === "button") add.onPress();
  expect(onPress).toHaveBeenCalled();
  const remove = menu?.type === "menu" ? menu.menu.items[1] : undefined;
  if (remove?.type === "action") remove.onPress();
  expect(onSelect).toHaveBeenCalledWith("delete");
});

test("iOS: a button that deletes is red, and sections stay apart", () => {
  const items = headerActions(colors, [
    {
      icon: "trash",
      accessibilityLabel: "Delete",
      onPress: () => {},
      destructive: true,
      testID: "delete",
    },
    {
      accessibilityLabel: "Options",
      sections: [
        {
          title: "Show as",
          items: [{ id: "bars", title: "Bars", checked: true }],
        },
        { items: [{ id: "edit", title: "Edit" }] },
      ],
      onSelect: () => {},
      testID: "menu",
    },
  ]).unstable_headerRightItems?.();
  expect(items).toMatchObject([
    { tintColor: colors.text.danger },
    {
      menu: {
        items: [
          {
            type: "submenu",
            inline: true,
            label: "Show as",
            items: [{ label: "Bars", state: "on" }],
          },
          { type: "submenu", inline: true, items: [{ label: "Edit" }] },
        ],
      },
    },
  ]);
});

test("a header with nothing to do has no buttons", () => {
  expect(headerActions(colors, []).unstable_headerRightItems).toBeUndefined();
});
