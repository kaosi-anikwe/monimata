// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AiKey, AiProvider } from "@monimata/shared-types";
import { AlertTriangle } from "@untitledui/icons/AlertTriangle";
import { Lock01 } from "@untitledui/icons/Lock01";
import { Send01 } from "@untitledui/icons/Send01";
import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  LinearTransition,
} from "react-native-reanimated";

import { errorMessage } from "@/lib/api/errors";
import { dayLabel } from "@/lib/time/day";
import {
  Button,
  Card,
  EmptyState,
  Icon,
  IconTile,
  ListGroup,
  ListRow,
  Text,
  layout,
  motion,
  space,
  stackHeader,
  useRolling,
  useTheme,
} from "@/ui";

import { useAiKey } from "../api/ai";
import { AddKeySheet } from "../components/AddKeySheet";
import { RemoveKeySheet } from "../components/RemoveKeySheet";
import { PROVIDER_IDS, PROVIDERS } from "../providers";

/** What a sheet opened with. Saving or removing a key changes the page while
 * its sheet still closes, and the sheet's words shouldn't change with it. */
type Opened = {
  sheet: "add" | "remove";
  provider: AiProvider;
  replacing: boolean;
};

const open = (url: string) => void WebBrowser.openBrowserAsync(url);

/**
 * AI predictions: the user's own key to an AI provider, which predicts the
 * Category of what MoniMata can't tell. It says what the provider sees before
 * a key is added, and with one, how it's doing.
 */
export function AiSettingsScreen() {
  const { colors } = useTheme();
  const ai = useAiKey();
  const key = ai.data;
  const [opened, setOpened] = useState<Opened>({
    sheet: "add",
    provider: "gemini",
    replacing: false,
  });
  const [presented, setPresented] = useState(false);
  const [openings, setOpenings] = useState(0);
  const show = (sheet: Opened["sheet"], provider: AiProvider) => {
    setOpened({ sheet, provider, replacing: Boolean(key) });
    setOpenings((n) => n + 1);
    setPresented(true);
  };
  const dismiss = () => setPresented(false);

  return (
    <>
      <Stack.Screen options={stackHeader(colors, "AI predictions")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="ai-settings"
      >
        {key !== undefined ? (
          <LayoutAnimationConfig skipEntering>
            <Text tone="secondary">
              When MoniMata can’t tell what a payment was for, your own AI
              account can predict its category. You still confirm new ones in
              Review.
            </Text>
            {key ? (
              <Animated.View key="key" {...fades} style={styles.section}>
                {key.problem ? (
                  <Problem
                    provider={key.provider}
                    problem={key.problem}
                    onReplace={() => show("add", key.provider)}
                  />
                ) : null}
                <KeyDetails aiKey={key} />
                <ListGroup>
                  <ListRow
                    title="Replace key"
                    accessory="chevron"
                    onPress={() => show("add", key.provider)}
                    testID="ai-key-replace"
                  />
                  <ListRow
                    title="Remove key"
                    accessory="chevron"
                    onPress={() => show("remove", key.provider)}
                    testID="ai-key-remove"
                  />
                </ListGroup>
              </Animated.View>
            ) : (
              <Animated.View key="none" {...fades}>
                <ListGroup title="Add a key from">
                  {PROVIDER_IDS.map((id) => (
                    <ListRow
                      key={id}
                      title={PROVIDERS[id].name}
                      subtitle={PROVIDERS[id].about}
                      accessory="chevron"
                      onPress={() => show("add", id)}
                      testID={`ai-provider-${id}`}
                    />
                  ))}
                </ListGroup>
              </Animated.View>
            )}
            <Animated.View
              layout={LinearTransition.duration(motion.duration.base)}
            >
              <ListGroup title="What it sees">
                <ListRow
                  leading={<IconTile icon={Send01} />}
                  title="Sent"
                  subtitle="Bank descriptions, which can name people, and your category names."
                />
                <ListRow
                  leading={<IconTile icon={Lock01} />}
                  title="Never sent"
                  subtitle="Amounts, balances, accounts or memos."
                />
              </ListGroup>
            </Animated.View>
          </LayoutAnimationConfig>
        ) : ai.isError ? (
          <EmptyState
            title="This didn’t load"
            body={errorMessage(ai.error)}
            action={{ label: "Try again", onPress: () => void ai.refetch() }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading"
            color={colors.text.secondary}
            style={styles.loading}
          />
        )}
      </ScrollView>

      <AddKeySheet
        key={`add-${openings}`}
        isPresented={presented && opened.sheet === "add"}
        onDismiss={dismiss}
        provider={opened.provider}
        replacing={opened.replacing}
      />
      <RemoveKeySheet
        key={`remove-${openings}`}
        isPresented={presented && opened.sheet === "remove"}
        onDismiss={dismiss}
        provider={opened.provider}
      />
    </>
  );
}

function KeyDetails({ aiKey }: { aiKey: AiKey }) {
  const { name, site, usageUrl } = PROVIDERS[aiKey.provider];
  // Right after a key is added it works through what waits, and this counts up.
  const filed = Math.round(useRolling(aiKey.filed_this_month, "filed").value);
  return (
    <ListGroup title={name}>
      <ListRow
        title="Added"
        trailing={
          <Text tone="secondary">{dayLabel(new Date(aiKey.added_at))}</Text>
        }
      />
      <ListRow
        title="Filed this month"
        trailing={
          <Text tone="secondary" testID="ai-filed">
            {filed === 0
              ? "None yet"
              : `${filed} ${filed === 1 ? "transaction" : "transactions"}`}
          </Text>
        }
      />
      <ListRow
        title="Usage and cost"
        subtitle={`On ${site}`}
        accessory="external"
        accessibilityHint="Opens in your browser"
        onPress={() => open(usageUrl)}
        testID="ai-usage"
      />
    </ListGroup>
  );
}

/** Why the key isn't filing anything, and what puts it right. */
function Problem({
  provider,
  problem,
  onReplace,
}: {
  provider: AiProvider;
  problem: NonNullable<AiKey["problem"]>;
  onReplace: () => void;
}) {
  const { name, site, billingUrl } = PROVIDERS[provider];
  const refused = problem === "refused";
  return (
    <Card style={styles.problem} testID="ai-problem">
      <View style={styles.problemText}>
        <Icon icon={AlertTriangle} size="md" tone="warning" />
        <Text variant="bodyMedium" style={styles.flex}>
          {refused
            ? `${name} no longer accepts this key. Add a new one to carry on.`
            : `Your ${name} account is out of credit. Once you add some, your next transaction gets it going again.`}
        </Text>
      </View>
      <Button
        size="sm"
        label={refused ? "Add a new key" : `Add credit at ${site}`}
        onPress={refused ? onReplace : () => open(billingUrl)}
        style={styles.selfStart}
        testID="ai-problem-action"
      />
    </Card>
  );
}

const fades = {
  entering: FadeIn.duration(motion.duration.base),
  exiting: FadeOut.duration(motion.duration.fast),
};

const styles = StyleSheet.create({
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  section: { gap: layout.sectionGap },
  loading: { marginTop: space[10] },
  problem: { gap: space[3] },
  problemText: { flexDirection: "row", gap: space[3] },
  flex: { flex: 1 },
  selfStart: { alignSelf: "flex-start" },
});
