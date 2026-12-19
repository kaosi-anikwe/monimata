import type { ReactNode } from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, space } from "../tokens";

export type SheetScaffoldProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned under the content, usually a primary Button. */
  footer?: ReactNode;
  /** Scroll the body (default). Turn off for short sheets sized to content. */
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Content layout for a sheet route: title, subtitle, body, and a footer pinned
 * above the home indicator. The sheet itself (detents, grabber) comes from the
 * router's native sheet presentation.
 */
export function SheetScaffold({
  title,
  subtitle,
  children,
  footer,
  scroll = true,
  style,
}: SheetScaffoldProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const Body = scroll ? ScrollView : View;
  return (
    <View
      style={[styles.root, { backgroundColor: colors.background.sheet }, style]}
    >
      <Body
        {...(scroll
          ? {
              contentContainerStyle: styles.body,
              keyboardShouldPersistTaps: "handled" as const,
            }
          : { style: styles.body })}
      >
        <View style={styles.header}>
          <Text variant="title3" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text tone="secondary">{subtitle}</Text> : null}
        </View>
        {children}
      </Body>
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, space[4]) },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: {
    padding: layout.screenPadding,
    paddingTop: space[6],
    gap: layout.sectionGap,
  },
  header: { gap: space[2] },
  footer: { paddingHorizontal: layout.screenPadding, paddingTop: space[3] },
});
