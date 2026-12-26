// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BottomSheet, RNHostView } from "@expo/ui";
import { useIsFocused } from "expo-router";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  type ReactNode,
} from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ListPositionContext,
  PlainListContext,
} from "../internal/ListContainer";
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
  /** What screen readers say for the subtitle, when it has an amount in it. */
  subtitleLabel?: string;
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
 * For a ScrollView or FlatList on a sheet: as wide as the sheet, so its rows
 * can show they're pressed from edge to edge.
 */
export const sheetScroll = StyleSheet.create({
  view: { marginHorizontal: -layout.screenPadding },
  content: { paddingHorizontal: layout.screenPadding },
});

const SheetEndContext = createContext<number>(space[6]);

/**
 * The last thing in a list that fills a tall sheet without a footer. On iOS
 * such a list runs to the bottom of the screen, and this lets its last row
 * scroll clear of the home indicator.
 */
export function SheetEnd() {
  const height = useContext(SheetEndContext);
  return <View style={{ height }} testID="sheet-end" />;
}

/**
 * A bottom sheet: the platform's own (SwiftUI's sheet on iOS, Material 3's
 * modal bottom sheet on Android, through `@expo/ui`), with its drag handle,
 * scrim, back gesture and keyboard handling. Its content is ours: title,
 * subtitle, body and a footer, in the brand's type and tokens.
 *
 * State-driven: render it where its trigger is, and open it by setting
 * `isPresented`. It closes when its screen is no longer the one showing.
 */
export function Sheet({
  isPresented,
  onDismiss,
  title,
  subtitle,
  subtitleLabel,
  children,
  footer,
  size = "fit",
  testID,
}: SheetProps) {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tall = size === "tall";
  const toEdge = ios && tall && !footer;

  // A push or the app icon's menu can open another screen while this is up.
  // The platform would leave the sheet over that screen, so it closes. A sheet
  // that's open from the start comes before its screen counts as showing, so
  // what matters is that the screen was showing and no longer is.
  const onScreen = useIsFocused();
  const wasOnScreen = useRef(false);
  const close = useEffectEvent(onDismiss);
  useEffect(() => {
    if (isPresented && wasOnScreen.current && !onScreen) close();
    wasOnScreen.current = onScreen;
  }, [isPresented, onScreen]);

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
        <View
          style={[
            styles.content,
            // A closed sheet is laid out before it has a width, and Yoga keeps
            // the width a `flex: 1` text had then, all on one line. With a
            // limit in that pass too, it wraps.
            { maxWidth: width },
            tall && styles.tall,
            toEdge && { bottom: -bottom, paddingBottom: 0 },
          ]}
        >
          {title ? (
            <View style={styles.header}>
              <Text variant="titleLarge" accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? (
                <Text tone="secondary" accessibilityLabel={subtitleLabel}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          ) : null}
          {children ? (
            <PlainListContext.Provider value>
              <ListPositionContext.Provider value={null}>
                <SheetEndContext.Provider
                  value={toEdge ? bottom + space[6] : space[6]}
                >
                  <View style={tall ? styles.fill : undefined}>{children}</View>
                </SheetEndContext.Provider>
              </ListPositionContext.Provider>
            </PlainListContext.Provider>
          ) : null}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </RNHostView>
    </BottomSheet>
  );
}

const ios = Platform.OS === "ios";

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    // iOS draws its handle over the content; Android's has a row of its own.
    paddingTop: ios ? space[6] : space[2],
    paddingBottom: space[6],
    gap: layout.sectionGap,
  },
  fill: { flex: 1 },
  // iOS lays a closed sheet out before it has a height, and Yoga keeps the
  // content's own height from that pass as its flex basis, so with `flex: 1` a
  // long list never shrinks to scroll. Pinned to the edges, it does.
  tall: ios ? StyleSheet.absoluteFill : { flex: 1 },
  header: { gap: space[2] },
  footer: { gap: space[2] },
});
