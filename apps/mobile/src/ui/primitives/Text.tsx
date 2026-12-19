import { Text as RNText, type TextProps as RNTextProps } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import {
  numericStyles,
  textStyles,
  type ColorTokens,
  type TextStyleName,
} from "../tokens";

export type TextTone = keyof ColorTokens["text"];

export type TextProps = RNTextProps & {
  /** Text style from the type scale. Defaults to `body`. */
  variant?: TextStyleName;
  /** Semantic colour. Defaults to `primary`. */
  tone?: TextTone;
};

/**
 * All app text goes through this component, so size, weight and colour come
 * from tokens. Text scales with the system text size; give containers room to
 * grow instead of capping it.
 */
export function Text({
  variant = "body",
  tone = "primary",
  style,
  ...props
}: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      style={[
        textStyles[variant],
        { color: colors.text[tone] },
        numericStyles.has(variant) && { fontVariant: ["tabular-nums"] },
        style,
      ]}
      {...props}
    />
  );
}
