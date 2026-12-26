// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Code02 } from "@untitledui/icons/Code02";
import { LinkExternal01 } from "@untitledui/icons/LinkExternal01";
import { Scales02 } from "@untitledui/icons/Scales02";
import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { appVersion, legalUrls, licenceUrl, sourceUrl } from "@/lib/config";
import {
  Button,
  Card,
  IconTile,
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
  type IconTileProps,
} from "@/ui";

import { FullLogo } from "../components/FullLogo";

const LOGO_WIDTH = 240;

const open = (url: string) => () => void WebBrowser.openBrowserAsync(url);

/** The logo and version, the source code, its licence, and the legal pages. */
export function AboutScreen() {
  const { colors } = useTheme();
  return (
    <>
      <Stack.Screen options={stackHeader(colors, "About")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="about"
      >
        <View style={styles.brand}>
          <FullLogo width={LOGO_WIDTH} />
          <View style={styles.lines}>
            <Text variant="bodyLarge" style={styles.center}>
              Every kobo, accounted for
            </Text>
            <Text tone="secondary" style={styles.center}>
              Version {appVersion}
            </Text>
          </View>
        </View>

        <About
          icon={Code02}
          title="Open source"
          action="View on GitHub"
          url={sourceUrl}
          testID="about-source"
        >
          MoniMata&apos;s source code is public, so anyone can see how it works.
        </About>
        <About
          icon={Scales02}
          title="Licence"
          action="Read the licence"
          url={licenceUrl}
          testID="about-licence"
        >
          Copyright © {new Date().getFullYear()} Desktop Technologies Limited.
          Licensed under the GNU Affero General Public License, version 3 or
          later, without any warranty.
        </About>

        <ListGroup>
          <ListRow
            title="Terms of Service"
            accessory="external"
            onPress={open(legalUrls.terms)}
            testID="about-terms"
          />
          <ListRow
            title="Privacy Policy"
            accessory="external"
            onPress={open(legalUrls.privacy)}
            testID="about-privacy"
          />
        </ListGroup>

        <View style={styles.foot}>
          <Text style={styles.center}>Built with 💚 for Nigerians</Text>
          <Text variant="bodySmall" tone="secondary" style={styles.center}>
            Desktop Technologies Limited
          </Text>
        </View>
      </ScrollView>
    </>
  );
}

/** A subject, what there is to know about it, and where to read more. */
function About({
  icon,
  title,
  action,
  url,
  children,
  testID,
}: {
  icon: IconTileProps["icon"];
  title: string;
  action: string;
  url: string;
  children: ReactNode;
  testID: string;
}) {
  return (
    <Card style={styles.card}>
      <View style={styles.title}>
        <IconTile icon={icon} />
        <Text
          variant="titleMedium"
          accessibilityRole="header"
          style={styles.name}
        >
          {title}
        </Text>
      </View>
      <Text tone="secondary">{children}</Text>
      <Button
        label={action}
        icon={LinkExternal01}
        variant="secondary"
        size="md"
        onPress={open(url)}
        testID={testID}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: layout.screenPadding,
    paddingBottom: space[10],
    gap: space[4],
  },
  brand: { alignItems: "center", gap: space[5], paddingVertical: space[8] },
  lines: { gap: space[1] },
  center: { textAlign: "center" },
  card: { gap: space[3] },
  title: { flexDirection: "row", alignItems: "center", gap: space[3] },
  name: { flex: 1 },
  foot: { marginTop: "auto", paddingTop: space[4], gap: space[1] },
});
