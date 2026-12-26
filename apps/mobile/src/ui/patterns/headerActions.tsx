// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ImageSourcePropType } from "react-native";

import type { Theme } from "../theme/ThemeProvider";
import type { HeaderAction, HeaderIcon } from "./headerActions.types";
import type { MenuItem } from "./Menu.types";

export type { HeaderAction, HeaderIcon } from "./headerActions.types";

// Untitled UI's icons as images, which is what a native bar button takes
// (scripts/native-icons.mjs).
const ICONS: Record<HeaderIcon | "more", ImageSourcePropType> = {
  check: require("../assets/header/check.png"),
  edit: require("../assets/header/edit.png"),
  eye: require("../assets/header/eye.png"),
  eyeOff: require("../assets/header/eye-off.png"),
  filter: require("../assets/header/filter.png"),
  more: require("../assets/header/more.png"),
  plus: require("../assets/header/plus.png"),
  settings: require("../assets/header/settings.png"),
  share: require("../assets/header/share.png"),
  trash: require("../assets/header/trash.png"),
  undo: require("../assets/header/undo.png"),
};

/**
 * The buttons on the right of a stack screen's header, as options for its
 * `Stack.Screen`. iOS: UIKit's own bar buttons and menus, which share one
 * piece of glass, with our icons. Android (`headerActions.android.tsx`):
 * Material's plain icon buttons.
 */
export function headerActions(
  colors: Theme["colors"],
  actions: readonly HeaderAction[],
) {
  return {
    unstable_headerRightItems:
      actions.length > 0
        ? () => actions.map((action) => barItem(colors, action))
        : undefined,
  };
}

function barItem(colors: Theme["colors"], action: HeaderAction) {
  const shared = {
    // Shown only if iOS folds the buttons into a menu for want of room.
    label: action.accessibilityLabel,
    accessibilityLabel: action.accessibilityLabel,
    identifier: action.testID,
  };
  if ("sections" in action) {
    const [first, ...rest] = action.sections;
    const item = menuItem(action.onSelect);
    return {
      ...shared,
      type: "menu" as const,
      icon: image("more"),
      tintColor: colors.text.primary,
      menu: {
        items:
          rest.length === 0
            ? (first?.items ?? []).map(item)
            : action.sections.map((section) => ({
                type: "submenu" as const,
                label: section.title ?? "",
                inline: true,
                items: section.items.map(item),
              })),
      },
    };
  }
  return {
    ...shared,
    type: "button" as const,
    icon: image(action.icon),
    tintColor: action.destructive ? colors.text.danger : colors.text.primary,
    onPress: action.onPress,
  };
}

function image(name: HeaderIcon | "more") {
  return { type: "image" as const, source: ICONS[name], tinted: true };
}

function menuItem(onSelect: (id: string) => void) {
  return (item: MenuItem) => ({
    type: "action" as const,
    label: item.title,
    destructive: item.destructive,
    disabled: item.disabled,
    state:
      item.checked === undefined
        ? undefined
        : item.checked
          ? ("on" as const)
          : ("off" as const),
    onPress: () => onSelect(item.id),
  });
}
