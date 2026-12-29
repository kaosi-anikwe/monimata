// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The layout every questionnaire page shares (Figma 55:10358): a title and a
 * hint under the progress header, the answers, and Continue at the bottom.
 * The answers scroll when large text makes them taller than the screen;
 * Continue stays put.
 */
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, layout, sizes, space, Text, useTheme } from "@/ui";

import { PageHeading } from "./PageHeading";
import { Rise } from "../stage/enter";

import { PROGRESS_HEADER_BOTTOM } from "./ProgressHeader";

/** Figma: titles start 62 pt under the status bar. */
export const QUESTION_TOP = 62;

export type QuestionAction = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export function QuestionPage({
  title,
  subtitle,
  action,
  secondary,
  note,
  inlineAction = false,
  children,
}: {
  title: string;
  subtitle?: string;
  action: QuestionAction;
  /** Under the action (the preview's "Edit options"). */
  secondary?: ReactNode;
  /** Above the title: "Signed in as" just after a sign-in. */
  note?: ReactNode;
  /**
   * The action right under the answers instead of at the bottom: for a
   * page that opens the keyboard, which would cover it.
   */
  inlineAction?: boolean;
  /** The answers. Wrap each block in `<Rise index>` from 2 on. */
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const bottom = useActionBottom();
  const button = (
    <Button
      label={action.label}
      onPress={action.onPress}
      disabled={action.disabled}
      loading={action.loading}
    />
  );
  const actionHeight =
    sizes.button.lg + (secondary ? sizes.button.lg + space[1] : 0);

  return (
    <View style={StyleSheet.absoluteFill}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        // Starts under the back button and progress bar, so what scrolls up
        // (at large text sizes) goes out of sight instead of under them.
        style={{ marginTop: insets.top + PROGRESS_HEADER_BOTTOM }}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: QUESTION_TOP - PROGRESS_HEADER_BOTTOM,
            paddingBottom: inlineAction
              ? bottom
              : bottom + actionHeight + space[3],
          },
        ]}
      >
        {note ? <View style={styles.note}>{note}</View> : null}
        <Rise index={0}>
          <PageHeading variant="titleLargeEmphasized">{title}</PageHeading>
        </Rise>
        {subtitle ? (
          <Rise index={1}>
            <Text variant="bodyMedium" tone="secondary" style={styles.subtitle}>
              {subtitle}
            </Text>
          </Rise>
        ) : null}
        <View style={styles.answers}>{children}</View>
        {inlineAction && <Rise index={3}>{button}</Rise>}
      </ScrollView>
      {!inlineAction && (
        <BottomActions>
          {button}
          {secondary}
        </BottomActions>
      )}
    </View>
  );
}

/** Space under the bottom action: Figma's 46 pt above the screen's edge. */
export function useActionBottom(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, space[4]) + space[3];
}

/**
 * The page's action, pinned to the bottom over the page colour, so content
 * scrolled under it is hidden. Pages that scroll leave room for it.
 */
export function BottomActions({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const bottom = useActionBottom();
  return (
    <View
      style={[
        styles.action,
        { paddingBottom: bottom, backgroundColor: colors.background.screen },
      ]}
    >
      <Rise index={8} style={styles.actionButtons}>
        {children}
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginBottom: space[3] },
  content: { flexGrow: 1, paddingHorizontal: layout.screenPadding },
  subtitle: { marginTop: space[1] },
  answers: { marginTop: space[8], gap: space[3], marginBottom: space[6] },
  action: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space[3],
    paddingHorizontal: layout.screenPadding,
  },
  actionButtons: { gap: space[1] },
});
