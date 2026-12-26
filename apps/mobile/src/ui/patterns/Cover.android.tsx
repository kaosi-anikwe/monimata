// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BackHandler, Modal, StyleSheet, View } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { layout } from "../tokens";
import type { CoverProps } from "./Cover.types";

/**
 * Hides the whole app, with any sheet, menu or dialog that's open, and leaves
 * it as it was underneath. On Android it's a dialog, which opens over the
 * others. Back leaves the app, as it does from any first screen.
 */
export function Cover({ visible, children, testID }: CoverProps) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => BackHandler.exitApp()}
    >
      <View
        style={[styles.cover, { backgroundColor: colors.background.screen }]}
        testID={testID}
      >
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  cover: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: layout.screenPadding,
  },
});
