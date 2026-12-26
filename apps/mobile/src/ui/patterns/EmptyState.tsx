// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Button } from "../primitives/Button";
import { Card } from "../primitives/Card";
import type { UntitledIcon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { space } from "../tokens";

type Action = { label: string; onPress: () => void; icon?: UntitledIcon };

export type EmptyStateProps = {
  title: string;
  body?: string;
  /** Decorative illustration above the title. */
  illustration?: ReactNode;
  /** Main call to action, a small primary button. */
  action?: Action;
  /** Secondary text action under it ("Watch how it works"). */
  secondaryAction?: Action;
  /** Draw inside an outlined card (default) or bare. */
  framed?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function EmptyState({
  title,
  body,
  illustration,
  action,
  secondaryAction,
  framed = true,
  style,
}: EmptyStateProps) {
  const content = (
    <View style={styles.content}>
      {illustration ? (
        <View importantForAccessibility="no-hide-descendants">
          {illustration}
        </View>
      ) : null}
      <View style={styles.text}>
        <Text
          variant="titleMedium"
          style={styles.center}
          accessibilityRole="header"
        >
          {title}
        </Text>
        {body ? (
          <Text variant="bodyMedium" tone="secondary" style={styles.center}>
            {body}
          </Text>
        ) : null}
      </View>
      {action || secondaryAction ? (
        <View style={styles.actions}>
          {action ? (
            <Button
              size="sm"
              label={action.label}
              icon={action.icon}
              onPress={action.onPress}
              style={styles.selfCenter}
            />
          ) : null}
          {secondaryAction ? (
            <Button
              size="sm"
              variant="secondary"
              label={secondaryAction.label}
              icon={secondaryAction.icon}
              onPress={secondaryAction.onPress}
              style={styles.selfCenter}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
  return framed ? (
    <Card style={[styles.card, style]}>{content}</Card>
  ) : (
    <View style={style}>{content}</View>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: space[6] },
  content: { alignItems: "center", gap: space[4], paddingHorizontal: space[4] },
  text: { gap: space[2], alignItems: "center" },
  center: { textAlign: "center" },
  actions: { gap: space[3], alignItems: "center" },
  selfCenter: { alignSelf: "center" },
});
