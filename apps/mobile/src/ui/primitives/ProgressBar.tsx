import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius, shadows, sizes } from "../tokens";
import { clamp01, progressColor, type ProgressTone } from "./progressTone";

export type ProgressBarProps = {
  /** 0 to 1; values outside are clamped. */
  value: number;
  /** `thin` 6 (questionnaire), `md` 14 (loans, categories), `lg` 24 (target card). */
  size?: keyof typeof sizes.progress;
  tone?: ProgressTone;
  /** Lime glow behind the fill (target card on dark green). */
  glow?: boolean;
  /** e.g. "Rent target". The percentage is announced with it. */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

export function ProgressBar({
  value,
  size = "md",
  tone = "brand",
  glow = false,
  accessibilityLabel,
  style,
}: ProgressBarProps) {
  const { colors } = useTheme();
  const fraction = clamp01(value);
  const height = sizes.progress[size];
  const [from, to] = colors.gradient.progress;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
      style={[
        styles.track,
        { height, backgroundColor: colors.background.track },
        style,
      ]}
    >
      {fraction > 0 && (
        <View
          style={[
            styles.fill,
            {
              width: `${fraction * 100}%`,
              minWidth: height,
              backgroundColor: progressColor(colors, tone),
              experimental_backgroundImage:
                tone === "brand"
                  ? `linear-gradient(90deg, ${from}, ${to})`
                  : undefined,
              boxShadow: glow ? shadows.glow : undefined,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: radius.full,
    overflow: "hidden",
    alignSelf: "stretch",
  },
  fill: { height: "100%", borderRadius: radius.full },
});
