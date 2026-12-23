import { BottomSheet, RNHostView } from "@expo/ui";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { ListPositionContext, OnSheetContext } from "../internal/ListContainer";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, space } from "../tokens";

export type SheetProps = {
  /** Shown while true; the platform animates it in and out. */
  isPresented: boolean;
  /**
   * The user closed it (swipe down, the scrim, Android back). Also call it
   * yourself, from a footer action, to close it: set `isPresented` false.
   */
  onDismiss: () => void;
  /** Left out when the body brings its own heading (an icon over a title). */
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  /** Under the body, usually a primary Button. */
  footer?: ReactNode;
  /**
   * `fit` (default): as tall as its content. `tall`: most of the screen, for
   * a long list that scrolls inside the body (give the list `flex: 1`).
   */
  size?: "fit" | "tall";
  testID?: string;
};

/**
 * A bottom sheet: the platform's own (SwiftUI's sheet on iOS, Material 3's
 * modal bottom sheet on Android, through `@expo/ui`), with its drag handle,
 * scrim, back gesture and keyboard handling. Its content is ours: title,
 * subtitle, body and a footer, in the brand's type and tokens.
 *
 * State-driven: render it where its trigger is, and open it by setting
 * `isPresented`.
 */
export function Sheet({
  isPresented,
  onDismiss,
  title,
  subtitle,
  children,
  footer,
  size = "fit",
  testID,
}: SheetProps) {
  const { colors } = useTheme();
  const tall = size === "tall";
  return (
    <BottomSheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      snapPoints={tall ? ["full"] : undefined}
      contentPadding={0}
      containerColor={colors.background.sheet}
      testID={testID}
    >
      {/* Fitted: as tall as the content. Tall: the sheet's full height. */}
      <RNHostView matchContents={tall ? false : { vertical: true }}>
        <View style={[styles.content, tall && styles.fill]}>
          {title ? (
            <View style={styles.header}>
              <Text variant="titleLarge" accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? <Text tone="secondary">{subtitle}</Text> : null}
            </View>
          ) : null}
          {children !== undefined ? (
            <OnSheetContext.Provider value>
              <ListPositionContext.Provider value={null}>
                <View style={tall ? styles.fill : undefined}>{children}</View>
              </ListPositionContext.Provider>
            </OnSheetContext.Provider>
          ) : null}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </RNHostView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[6],
    gap: layout.sectionGap,
  },
  fill: { flex: 1 },
  header: { gap: space[2] },
  footer: { gap: space[2] },
});
