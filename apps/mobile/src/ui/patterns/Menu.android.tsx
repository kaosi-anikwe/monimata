// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  Box,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
  Host,
  Icon as ComposeIcon,
  RNHostView,
  SelectableDropdownMenuItem,
  Spacer,
  Text as ComposeText,
} from "@expo/ui/jetpack-compose";
import {
  height,
  padding,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import { Fragment, useState } from "react";
import { DotsVertical } from "@untitledui/icons/DotsVertical";
import { Pressable, View } from "react-native";

import { impactFeedback, pressedColor } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { sizes, space, textStyles } from "../tokens";
import type { MenuItem, MenuProps } from "./Menu.types";
import { MenuTrigger } from "./MenuTrigger";

export type { MenuItem, MenuProps, MenuSection } from "./Menu.types";

const CHECK = require("../assets/check.xml");
// Compose's MenuDefaults.GroupSpacing and LeadingIconSize.
const GROUP_SPACING = 2;
const ICON_SIZE = 20;
const SHADOW_ROOM = 6;
// Manrope, as in the rest of the app, at the `lead` size.
const ITEM_TEXT = {
  fontFamily: textStyles.labelLarge.fontFamily,
  fontSize: textStyles.labelLarge.fontSize,
};

/**
 * Android: Material 3's dropdown menu through `@expo/ui`'s Compose layer, so
 * it can wear the brand's colours (`@expo/ui`'s MenuView takes only the
 * system palette): our card surface, and the brand tint and green for the
 * chosen item, items in Manrope, and Material's vertical ⋮ for the trigger. Sections are separate groups; Material menus have no section
 * titles.
 */
export function Menu({
  icon = DotsVertical,
  trigger,
  plain,
  accessibilityLabel,
  sections,
  onSelect,
  testID,
}: MenuProps) {
  const { colors, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const visible = sections.filter((section) => section.items.length > 0);

  const choose = (item: MenuItem) => {
    setOpen(false);
    onSelect(item.id);
  };
  const itemColors = (item: MenuItem) => {
    const text = item.destructive ? colors.text.danger : colors.text.primary;
    return {
      textColor: text,
      leadingIconColor: text,
      disabledTextColor: colors.text.secondary,
      selectedTextColor: colors.text.brand,
      selectedLeadingIconColor: colors.text.brand,
      selectedContainerColor: colors.background.brandTint,
      // Material tints unchosen and disabled items with its own palette;
      // ours sit on the menu's card surface.
      containerColor: colors.background.card,
      disabledContainerColor: colors.background.card,
      disabledLeadingIconColor: colors.text.secondary,
    };
  };

  return (
    <View testID={testID}>
      <Host colorScheme={scheme} matchContents>
        <Box>
          <RNHostView matchContents>
            <Pressable
              onPress={() => {
                impactFeedback();
                setOpen(true);
              }}
              android_disableSound
              hitSlop={plain ? space[1] : undefined}
              android_ripple={
                plain
                  ? {
                      color: pressedColor(colors.text.primary),
                      borderless: true,
                      radius: sizes.barButton / 2,
                    }
                  : undefined
              }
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
            </Pressable>
          </RNHostView>
          <DropdownMenuPopup
            expanded={open}
            onDismissRequest={() => setOpen(false)}
            // Clipped popups lose the status bar offset and detach from the
            // trigger near the edges, as in @expo/ui's MenuView.
            properties={{ clippingEnabled: false }}
            // Room above and below the groups for their shadow, which the popup
            // window would otherwise cut flat.
            modifiers={[
              verticalScroll(),
              padding(0, SHADOW_ROOM, 0, SHADOW_ROOM),
            ]}
          >
            {visible.map((section, groupIndex) => (
              <Fragment key={groupIndex}>
                {groupIndex > 0 && (
                  <Spacer modifiers={[height(GROUP_SPACING)]} />
                )}
                <DropdownMenuGroup
                  shapes={{ index: groupIndex, count: visible.length }}
                  containerColor={colors.background.card}
                >
                  {section.items.map((item, index) => {
                    const shape = { index, count: section.items.length };
                    const enabled = !item.disabled;
                    return item.checked === undefined ? (
                      <DropdownMenuItem
                        key={item.id}
                        enabled={enabled}
                        shape={shape}
                        elementColors={itemColors(item)}
                        onClick={() => choose(item)}
                      >
                        <DropdownMenuItem.Text>
                          <ComposeText style={ITEM_TEXT}>
                            {item.title}
                          </ComposeText>
                        </DropdownMenuItem.Text>
                      </DropdownMenuItem>
                    ) : (
                      <SelectableDropdownMenuItem
                        key={item.id}
                        selected={item.checked}
                        enabled={enabled}
                        shapes={shape}
                        colors={itemColors(item)}
                        onClick={() => choose(item)}
                      >
                        <SelectableDropdownMenuItem.Text>
                          <ComposeText style={ITEM_TEXT}>
                            {item.title}
                          </ComposeText>
                        </SelectableDropdownMenuItem.Text>
                        <SelectableDropdownMenuItem.SelectedLeadingIcon>
                          <ComposeIcon source={CHECK} size={ICON_SIZE} />
                        </SelectableDropdownMenuItem.SelectedLeadingIcon>
                      </SelectableDropdownMenuItem>
                    );
                  })}
                </DropdownMenuGroup>
              </Fragment>
            ))}
          </DropdownMenuPopup>
        </Box>
      </Host>
    </View>
  );
}
