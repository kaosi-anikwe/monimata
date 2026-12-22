import { Check } from "@untitledui/icons/Check";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import type { ReactNode } from "react";
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { sizes, space } from "../tokens";

export type ListRowProps = {
  title: string;
  /** Second line: a string, or a node for "Groceries · Uncleared". */
  subtitle?: ReactNode;
  /** Usually an IconTile, ProgressRing or Avatar. */
  leading?: ReactNode;
  /** Usually an Amount or Badge. */
  trailing?: ReactNode;
  /** `chevron` for navigation rows, `check` for the selected row in a picker. */
  accessory?: "chevron" | "check";
  onPress?: () => void;
  /** Defaults to the title and subtitle text. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Row inside a ListGroup: leading tile, title and subtitle, trailing value.
 * Pressable when given `onPress`; it reads as one element to screen readers.
 */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  accessory,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ListRowProps) {
  // At large text the trailing value goes under the text, so neither the
  // title nor an amount breaks mid-word in a narrow column.
  const stacked = useWindowDimensions().fontScale >= STACK_AT_FONT_SCALE;
  const content = (
    <>
      {leading}
      <View style={styles.text}>
        <Text variant="bodyLarge">{title}</Text>
        {typeof subtitle === "string" ? (
          <Text variant="bodyMedium" tone="secondary">
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
        {stacked && trailing ? (
          <View style={styles.under}>{trailing}</View>
        ) : null}
      </View>
      {stacked ? null : trailing}
      {accessory === "chevron" && (
        <Icon icon={ChevronRight} size="md" tone="secondary" />
      )}
      {accessory === "check" && <Icon icon={Check} size="md" tone="brand" />}
    </>
  );

  const label =
    accessibilityLabel ??
    (typeof subtitle === "string" ? `${title}, ${subtitle}` : title);

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={[styles.row, style]}
      >
        {content}
      </View>
    );
  }
  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={
        accessory === "check" ? { selected: true } : undefined
      }
      pressedScale={1}
      pressedOpacity={0.6}
      onPress={onPress}
      testID={testID}
      style={[styles.row, style]}
    >
      {content}
    </FeedbackPressable>
  );
}

const STACK_AT_FONT_SCALE = 1.5;

const styles = StyleSheet.create({
  row: {
    minHeight: sizes.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2.5],
    paddingVertical: space[1],
  },
  text: { flex: 1, gap: space[0.5] },
  under: { alignSelf: "flex-start" },
});
