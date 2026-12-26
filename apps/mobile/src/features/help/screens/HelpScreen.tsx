// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Help } from "@monimata/shared-types";
import * as Clipboard from "expo-clipboard";
import { Stack } from "expo-router";
import { useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";

import { appPlatform, appVersion, supportEmail } from "@/lib/config";
import {
  layout,
  SegmentedPill,
  Snackbar,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useHelp } from "../api/help";
import { LoadState } from "../components/LoadState";
import { Read } from "../components/Read";
import { Support } from "../components/Support";
import { Watch } from "../components/Watch";

type Tab = "watch" | "read" | "support";

/** Those with something in them: Watch comes with the first video. */
const tabsOf = ({
  videos,
  sections,
}: Help): { value: Tab; label: string }[] => [
  ...(videos.length > 0 ? [{ value: "watch" as const, label: "Watch" }] : []),
  ...(sections.length > 0 ? [{ value: "read" as const, label: "Read" }] : []),
  { value: "support", label: "Support" },
];

/** Videos to watch, guides and posts to read, and answers and support. */
export function HelpScreen() {
  const { colors } = useTheme();
  const help = useHelp();
  const [picked, setPicked] = useState<Tab>();
  const [copied, setCopied] = useState(false);

  const tabs = help.data ? tabsOf(help.data) : [];
  // The first, until one is picked.
  const tab = (tabs.find(({ value }) => value === picked) ?? tabs[0])?.value;

  const write = () =>
    void Linking.openURL(supportMail).catch(async () => {
      await Clipboard.setStringAsync(supportEmail);
      setCopied(true);
    });

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Help")} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID="help"
      >
        {help.data && tab ? (
          <>
            {tabs.length > 1 ? (
              <SegmentedPill
                options={tabs}
                value={tab}
                onChange={setPicked}
                accessibilityLabel="Help"
                testID="help-tabs"
              />
            ) : null}
            {tab === "watch" ? <Watch videos={help.data.videos} /> : null}
            {tab === "read" ? <Read sections={help.data.sections} /> : null}
            {tab === "support" ? (
              <Support questions={help.data.questions} onWrite={write} />
            ) : null}
          </>
        ) : (
          <>
            <LoadState query={help} title="Help didn't load" />
            <Support onWrite={write} />
          </>
        )}
      </ScrollView>
      {copied ? (
        <Snackbar
          message={`No email app here. ${supportEmail} is copied.`}
          onHide={() => setCopied(false)}
          testID="help-copied"
        />
      ) : null}
    </View>
  );
}

/** With the version, which support would only have to ask for. */
const supportMail = `mailto:${supportEmail}?subject=${encodeURIComponent(
  "Help with MoniMata",
)}&body=${encodeURIComponent(
  `\n\n\nMoniMata ${appVersion} on ${appPlatform === "ios" ? "iPhone" : "Android"}`,
)}`;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
});
