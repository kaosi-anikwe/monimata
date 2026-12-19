import * as Haptics from "expo-haptics";
import { Platform, type ViewStyle } from "react-native";

/** Light impact for buttons that commit an action. */
export function impactFeedback() {
  if (Platform.OS === "web") return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Selection tick for chips, segments and options. */
export function selectionFeedback() {
  if (Platform.OS === "web") return;
  void Haptics.selectionAsync().catch(() => {});
}

/** Shared pressed state for custom pressables: a slight dim and shrink. */
export function pressedStyle(pressed: boolean): ViewStyle | undefined {
  return pressed ? { opacity: 0.85, transform: [{ scale: 0.98 }] } : undefined;
}

/** Extends a control shorter than `height` to a 44pt touch target. */
export function hitSlopFor(height: number, touchTarget = 44) {
  const v = Math.max(0, Math.ceil((touchTarget - height) / 2));
  return { top: v, bottom: v, left: 0, right: 0 };
}
