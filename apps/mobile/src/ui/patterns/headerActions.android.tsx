// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Check } from "@untitledui/icons/Check";
import { Edit02 } from "@untitledui/icons/Edit02";
import { Eye } from "@untitledui/icons/Eye";
import { EyeOff } from "@untitledui/icons/EyeOff";
import { FilterLines } from "@untitledui/icons/FilterLines";
import { FlipBackward } from "@untitledui/icons/FlipBackward";
import { Plus } from "@untitledui/icons/Plus";
import { Settings01 } from "@untitledui/icons/Settings01";
import { Share07 } from "@untitledui/icons/Share07";
import { Trash01 } from "@untitledui/icons/Trash01";
import { StyleSheet, View } from "react-native";

import type { UntitledIcon } from "../primitives/Icon";
import { IconButton } from "../primitives/IconButton";
import type { Theme } from "../theme/ThemeProvider";
import { space } from "../tokens";
import type { HeaderAction, HeaderIcon } from "./headerActions.types";
import { Menu } from "./Menu";

export type { HeaderAction, HeaderIcon } from "./headerActions.types";

const ICONS: Record<HeaderIcon, UntitledIcon> = {
  check: Check,
  edit: Edit02,
  eye: Eye,
  eyeOff: EyeOff,
  filter: FilterLines,
  plus: Plus,
  settings: Settings01,
  share: Share07,
  trash: Trash01,
  undo: FlipBackward,
};

/**
 * Android's header buttons: icon buttons with no container, as Material 3
 * puts them in a top app bar. iOS's are in `headerActions.tsx`.
 */
export function headerActions(
  _colors: Theme["colors"],
  actions: readonly HeaderAction[],
) {
  return {
    headerRight:
      actions.length > 0 ? () => <Actions actions={actions} /> : undefined,
  };
}

function Actions({ actions }: { actions: readonly HeaderAction[] }) {
  return (
    <View style={styles.row}>
      {actions.map((action) =>
        "sections" in action ? (
          <Menu key={action.testID} plain {...action} />
        ) : (
          <IconButton
            key={action.testID}
            plain
            icon={ICONS[action.icon]}
            tone={action.destructive ? "danger" : "primary"}
            accessibilityLabel={action.accessibilityLabel}
            onPress={action.onPress}
            testID={action.testID}
          />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
