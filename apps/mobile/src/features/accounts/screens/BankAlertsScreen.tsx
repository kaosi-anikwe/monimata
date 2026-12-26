// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Check } from "@untitledui/icons/Check";
import { Copy01 } from "@untitledui/icons/Copy01";
import * as Clipboard from "expo-clipboard";
import { Stack, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ALERTS_GUIDE, articleHref } from "@/features/help";
import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  Card,
  OptionRow,
  Text,
  layout,
  radius,
  space,
  stackHeader,
  successFeedback,
  useTheme,
} from "@/ui";

import { useAccounts, useSupportedBanks } from "../api/accounts";
import { FILTER_FILE, useForwarding, useSaveFilterFile } from "../api/alerts";
import { BankLogo } from "../components/BankLogo";

/** How long "Copied" shows before the button reads "Copy" again. */
const COPIED_MS = 2000;

/**
 * Set up bank alerts: the user's Forwarding Address, a Gmail filter file for
 * the banks they pick, and the three steps in Gmail. Help's guide has the long
 * version with pictures.
 */
export function BankAlertsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const forwarding = useForwarding();
  const banks = useSupportedBanks();
  const accounts = useAccounts();
  const save = useSaveFilterFile();
  const [copied, setCopied] = useState(false);

  const alertBanks = useMemo(
    () => (banks.data ?? []).filter((b) => b.channels.includes("email")),
    [banks.data],
  );
  // The banks of the user's accounts are ticked to start with.
  const owned = useMemo(
    () =>
      new Set(
        (accounts.data ?? [])
          .filter((a) => !a.closed_at && a.bank_slug)
          .map((a) => a.bank_slug as string),
      ),
    [accounts.data],
  );
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = picked ?? owned;
  const toggle = (slug: string) => {
    const next = new Set(chosen);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    setPicked(next);
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const address = forwarding.data?.address;
  const copy = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    successFeedback();
    setCopied(true);
  };

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Set up bank alerts")} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID="bank-alerts"
      >
        <Text tone="secondary">
          Your bank emails you an alert for every transaction. Forward those
          alerts from Gmail and MoniMata records each one as it happens.
          Gmail&apos;s settings need a computer, or Chrome on your phone in
          desktop mode.
        </Text>

        <Section title="Your forwarding address">
          <Card padded style={styles.address}>
            <Text
              variant="titleMedium"
              selectable
              style={styles.flex}
              testID="bank-alerts-address"
            >
              {address ??
                (forwarding.isError ? errorMessage(forwarding.error) : "…")}
            </Text>
            <Button
              label={copied ? "Copied" : "Copy"}
              icon={copied ? Check : Copy01}
              size="sm"
              variant="secondary"
              disabled={!address}
              onPress={() => void copy()}
              testID="bank-alerts-copy"
            />
          </Card>
        </Section>

        <Section title="Banks to forward">
          <View style={styles.banks}>
            {alertBanks.map((bank) => (
              <OptionRow
                key={bank.slug}
                role="checkbox"
                label={bank.name}
                leading={
                  <BankLogo logoUrl={bank.logo_url} institution={bank.name} />
                }
                selected={chosen.has(bank.slug)}
                onPress={() => toggle(bank.slug)}
                testID={`bank-alerts-bank-${bank.slug}`}
              />
            ))}
          </View>
          <Text variant="bodyMedium" tone="secondary">
            The filter file only forwards alerts from these banks. When you add
            a bank later, save a new file and import it again.
          </Text>
          {save.isError ? (
            <Text tone="danger">{errorMessage(save.error)}</Text>
          ) : null}
          <Button
            label="Save filter file"
            disabled={chosen.size === 0}
            loading={save.isPending}
            onPress={() => save.mutate([...chosen])}
            testID="bank-alerts-save"
          />
        </Section>

        <Section title="In Gmail">
          <Step n={1}>
            Open Settings, then See all settings, then Forwarding and POP/IMAP.
            Choose Add a forwarding address and paste your address.
          </Step>
          <Step n={2}>
            {forwarding.data?.requested_at
              ? "Gmail asked to forward to MoniMata, and we emailed you its confirmation link. Open it to finish."
              : "MoniMata emails you Gmail’s confirmation link. Open it to finish."}
          </Step>
          <Step n={3}>
            Open Filters and Blocked Addresses, then Import filters. Choose{" "}
            {FILTER_FILE}, then Create filters.
          </Step>
        </Section>

        <Text
          tone="brand"
          accessibilityRole="link"
          onPress={() => router.push(articleHref(ALERTS_GUIDE))}
          style={styles.guide}
          testID="bank-alerts-guide"
        >
          Read the full guide
        </Text>
      </ScrollView>
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text variant="titleSmall" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.step}>
      <View
        style={[
          styles.stepNumber,
          { backgroundColor: colors.background.brandTint },
        ]}
      >
        <Text variant="labelLarge" tone="brand">
          {n}
        </Text>
      </View>
      <Text style={styles.flex}>{children}</Text>
    </View>
  );
}

const STEP_NUMBER = 28;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  section: { gap: space[3] },
  address: { flexDirection: "row", alignItems: "center", gap: space[3] },
  flex: { flex: 1 },
  banks: { gap: space[2] },
  step: { flexDirection: "row", gap: space[3], alignItems: "flex-start" },
  stepNumber: {
    width: STEP_NUMBER,
    height: STEP_NUMBER,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  guide: { textAlign: "center", paddingVertical: space[3] },
});
