import {
  toggleAmountsHidden,
  useAmountsHidden,
} from "@/lib/preferences/amounts";

import type { HeaderAction } from "./headerActions.types";

/** The eye for a header (`headerActions`), on a screen that's mostly amounts. */
export function useHideAmountsAction(): HeaderAction {
  const hidden = useAmountsHidden((state) => state.hidden);
  return {
    icon: hidden ? "eyeOff" : "eye",
    accessibilityLabel: hidden ? "Show amounts" : "Hide amounts",
    onPress: toggleAmountsHidden,
    testID: "hide-amounts",
  };
}
