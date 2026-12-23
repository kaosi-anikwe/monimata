import { Plus } from "@untitledui/icons/Plus";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { impactFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, shadows } from "../tokens";
import { FAB_MARGIN, FAB_SIZE, type FabProps } from "./Fab.types";
import { Icon } from "./Icon";

export type { FabProps } from "./Fab.types";

/**
 * The button for a screen's main action, floating over its bottom corner.
 * iOS has no such control, so it's ours: round, above the tab bar. Android
 * (`Fab.android.tsx`): Material's.
 */
export function Fab({ accessibilityLabel, onPress, testID }: FabProps) {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        impactFeedback();
        onPress();
      }}
      testID={testID}
      style={[
        styles.button,
        { bottom: bottom + FAB_MARGIN, backgroundColor: colors.accent.lime },
      ]}
    >
      <Icon icon={Plus} size="lg" color={colors.text.onAccent} />
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: FAB_MARGIN,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: shadows.button,
  },
});
