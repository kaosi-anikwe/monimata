// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The layout of Sign in and the Forgot password pages (Figma 76:1968): a
 * green header with a back chevron, and a white sheet with the logo, a title
 * and the form. The header, sheet and logo belong to the stage; this page
 * lays its content over them and scrolls, and the stage's logo and sheet
 * scroll with it, under a header band that keeps the back chevron and the
 * status bar on green.
 */
import { ChevronLeft } from "@untitledui/icons/ChevronLeft";
import { useEffect, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, space, Text, useTheme } from "@/ui";

import { Rise } from "../stage/enter";
import {
  AUTH_LOGO,
  authLogoCenter,
  authSheetTop,
  springs,
  type Frame,
} from "../stage/poses";
import { authHeaderImage, useStageScroll } from "../stage/Stage";

/** Figma: the form is 314 wide on a 402 frame. */
export const AUTH_INSET = 44;

export function AuthPage({
  frame,
  title,
  subtitle,
  onBack,
  children,
  footer,
}: {
  frame: Frame;
  title: string;
  subtitle: string;
  onBack: () => void;
  /** The form. Wrap each block in `<Rise index>` from 2 on. */
  children: ReactNode;
  /** Pinned to the bottom of the sheet when the form is short. */
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const scroll = useStageScroll();

  const onScroll = useAnimatedScrollHandler((event) => {
    scroll?.set(event.contentOffset.y);
  });

  // The next page starts unscrolled: bring the logo and sheet back.
  useEffect(
    () => () => {
      scroll?.set(withSpring(0, springs.settle));
    },
    [scroll],
  );

  // At rest the stage's own header shows; once the page scrolls, the band
  // covers what scrolls up past the sheet's resting edge. It matches the
  // stage's gradient exactly, so it appears without a seam.
  const band = useAnimatedStyle(() => ({
    opacity: scroll && scroll.get() > 0 ? 1 : 0,
  }));

  const contentTop = authLogoCenter(frame) + AUTH_LOGO / 2 + space[2];

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            minHeight: frame.height,
            paddingTop: contentTop,
            paddingBottom: insets.bottom + space[4],
            paddingHorizontal: AUTH_INSET,
          },
        ]}
      >
        <Rise index={0}>
          <Text
            variant="headlineSmallEmphasized"
            style={styles.center}
            accessibilityRole="header"
          >
            {title}
          </Text>
        </Rise>
        <Rise index={1}>
          <Text tone="secondary" style={[styles.center, styles.subtitle]}>
            {subtitle}
          </Text>
        </Rise>
        <View style={styles.form}>{children}</View>
        {footer && <View style={styles.footer}>{footer}</View>}
      </Animated.ScrollView>
      <Animated.View
        pointerEvents="none"
        style={[styles.band, { height: authSheetTop(frame) }, band]}
      >
        <View
          style={{
            width: frame.width,
            height: frame.height,
            experimental_backgroundImage: authHeaderImage(
              colors.onboarding.authHeader,
            ),
          }}
        />
      </Animated.View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        hitSlop={space[2]}
        style={[styles.back, { top: insets.top + space[2.5] }]}
      >
        <Icon icon={ChevronLeft} size="lg" color={colors.onboarding.onHeader} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  band: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    overflow: "hidden",
  },
  back: {
    position: "absolute",
    left: space[1.5],
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { textAlign: "center" },
  subtitle: { marginTop: space[0.5] },
  form: { marginTop: space[5], gap: space[3] },
  footer: { flexGrow: 1, justifyContent: "flex-end", paddingTop: space[8] },
});
