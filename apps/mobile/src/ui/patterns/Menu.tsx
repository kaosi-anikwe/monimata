// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { MenuView, type MenuAction } from "@expo/ui/community/menu";
import { DotsHorizontal } from "@untitledui/icons/DotsHorizontal";
import { View } from "react-native";

import type { MenuProps } from "./Menu.types";
import { MenuTrigger } from "./MenuTrigger";

export type { MenuItem, MenuProps, MenuSection } from "./Menu.types";

/**
 * A round icon button that opens the platform's own menu: SwiftUI's Menu on
 * iOS (here, through `@expo/ui`'s MenuView), Material 3's dropdown menu on
 * Android (`Menu.android.tsx`, in the brand's colours). The trigger is drawn
 * like IconButton, with each platform's own "more" icon by default (⋯ on
 * iOS, ⋮ on Android); the menu handles the press, so the trigger itself isn't
 * a second button.
 */
export function Menu({
  icon = DotsHorizontal,
  trigger,
  plain,
  accessibilityLabel,
  sections,
  onSelect,
  testID,
}: MenuProps) {
  const actions: MenuAction[] = sections.map((section, index) => ({
    id: `section-${index}`,
    title: section.title ?? "",
    displayInline: true,
    subactions: section.items.map((item) => ({
      id: item.id,
      title: item.title,
      state:
        item.checked === undefined ? undefined : item.checked ? "on" : "off",
      attributes: { destructive: item.destructive, disabled: item.disabled },
    })),
  }));

  return (
    <MenuView
      actions={actions}
      onPressAction={({ nativeEvent }) => onSelect(nativeEvent.event)}
      testID={testID}
    >
      {trigger ? (
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
        >
          {trigger}
        </View>
      ) : (
        <MenuTrigger
          icon={icon}
          accessibilityLabel={accessibilityLabel}
          plain={plain}
        />
      )}
    </MenuView>
  );
}
