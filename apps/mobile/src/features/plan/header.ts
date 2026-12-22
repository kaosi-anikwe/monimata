import type { Theme } from "@/ui";
import { textStyles } from "@/ui";

/** The native stack header of a screen pushed over the Plan. */
export function stackHeader(colors: Theme["colors"], title: string) {
  return {
    headerShown: true,
    title,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background.screen },
    headerTintColor: colors.text.primary,
    headerTitleStyle: {
      fontFamily: textStyles.titleLarge.fontFamily,
      fontSize: textStyles.titleLarge.fontSize,
    },
    headerBackButtonDisplayMode: "minimal" as const,
  };
}
