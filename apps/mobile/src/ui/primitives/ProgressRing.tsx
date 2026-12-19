import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useTheme } from "../theme/ThemeProvider";
import { sizes } from "../tokens";
import { clamp01, progressColor, type ProgressTone } from "./progressTone";

export type ProgressRingProps = {
  /** 0 to 1; values outside are clamped. */
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: ProgressTone;
  /** Centre content: a category emoji or an icon. */
  children?: ReactNode;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

/** Circular progress around an icon or emoji (category rows, loan overview). */
export function ProgressRing({
  value,
  size = sizes.ring.size,
  strokeWidth = sizes.ring.stroke,
  tone = "positive",
  children,
  accessibilityLabel,
  style,
}: ProgressRingProps) {
  const { colors } = useTheme();
  const fraction = clamp01(value);
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const c = size / 2;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
      style={[{ width: size, height: size }, styles.center, style]}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={colors.background.track}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {fraction > 0 && (
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke={progressColor(colors, tone)}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - fraction)}
            fill="none"
            transform={`rotate(-90 ${c} ${c})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});
