import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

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

/** Success notification: something the user waited on went through. */
export function successFeedback() {
  if (Platform.OS === "web") return;
  void Haptics.notificationAsync(
    Haptics.NotificationFeedbackType.Success,
  ).catch(() => {});
}

/** Extends a control shorter than `height` to a 44pt touch target. */
export function hitSlopFor(height: number, touchTarget = 44) {
  const v = Math.max(0, Math.ceil((touchTarget - height) / 2));
  return { top: v, bottom: v, left: 0, right: 0 };
}

/** How strongly the content's colour shows over something pressed. */
export const PRESSED = 0.1;

/** Android's ripple: a "#RRGGBB" colour at the pressed state's strength. */
export function pressedColor(hex: string): string {
  return `${hex}${Math.round(PRESSED * 255)
    .toString(16)
    .padStart(2, "0")}`;
}
