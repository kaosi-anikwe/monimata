// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { FloatingActionButton, Host, Icon } from "@expo/ui/jetpack-compose";
import { semantics } from "@expo/ui/jetpack-compose/modifiers";
import { StyleSheet, View } from "react-native";

import { impactFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { FAB_MARGIN, type FabProps } from "./Fab.types";

export type { FabProps } from "./Fab.types";

const PLUS = require("../assets/plus.xml");
/** Space inside the host for the button's shadow, which it would clip. */
const SHADOW = 8;

/** Android: Material 3's floating action button, in the brand's lime. */
export function Fab({ accessibilityLabel, onPress, testID }: FabProps) {
  const { scheme, colors } = useTheme();
  return (
    <View pointerEvents="box-none" style={styles.place}>
      <View testID={testID} style={styles.shadow}>
        <Host matchContents colorScheme={scheme}>
          <FloatingActionButton
            containerColor={colors.accent.lime}
            // On Compose's own button, the one a finger finds. A label on a
            // view around it makes two, and this one says only "Button".
            modifiers={[semantics({ contentDescription: accessibilityLabel })]}
            onClick={() => {
              impactFeedback();
              onPress();
            }}
          >
            <FloatingActionButton.Icon>
              <Icon source={PLUS} size={24} tint={colors.text.onAccent} />
            </FloatingActionButton.Icon>
          </FloatingActionButton>
        </Host>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    right: FAB_MARGIN - SHADOW,
    bottom: FAB_MARGIN - SHADOW,
  },
  shadow: { padding: SHADOW },
});
