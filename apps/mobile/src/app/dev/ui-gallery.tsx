// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Design-system gallery (development builds only). Every src/ui token and
 * component appears here, so it can be checked on iOS and Android, in light
 * and dark, and at large text sizes before screens use it.
 */
import { Home05 } from "@untitledui/icons/Home05";
import { Bank } from "@untitledui/icons/Bank";
import { Wallet02 } from "@untitledui/icons/Wallet02";
import { CoinsStacked03 } from "@untitledui/icons/CoinsStacked03";
import { BarChart10 } from "@untitledui/icons/BarChart10";
import { Bell01 } from "@untitledui/icons/Bell01";
import { ChevronLeft } from "@untitledui/icons/ChevronLeft";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { PlusCircle } from "@untitledui/icons/PlusCircle";
import { Calendar } from "@untitledui/icons/Calendar";
import { Eye } from "@untitledui/icons/Eye";
import { Edit03 } from "@untitledui/icons/Edit03";
import { DotsVertical } from "@untitledui/icons/DotsVertical";
import { Redirect, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ComponentGallery } from "@/features/dev-gallery/ComponentGallery";
import {
  colorSchemes,
  Icon,
  layout,
  radius,
  shadows,
  space,
  Switch,
  Text,
  textStyles,
  ThemeProvider,
  useTheme,
  type ColorSchemeName,
  type TextStyleName,
  type UntitledIcon,
} from "@/ui";

const galleryIcons: Record<string, UntitledIcon> = {
  Home05,
  Bank,
  Wallet02,
  CoinsStacked03,
  BarChart10,
  Bell01,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  Calendar,
  Eye,
  Edit03,
  DotsVertical,
};

export default function UiGalleryRoute() {
  const system = useTheme().scheme;
  const [scheme, setScheme] = useState<ColorSchemeName>(system);
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ThemeProvider scheme={scheme}>
      <Gallery
        scheme={scheme}
        onToggleScheme={() => setScheme(scheme === "dark" ? "light" : "dark")}
      />
    </ThemeProvider>
  );
}

function Gallery({
  scheme,
  onToggleScheme,
}: {
  scheme: ColorSchemeName;
  onToggleScheme: () => void;
}) {
  const { colors } = useTheme();
  const [switchOn, setSwitchOn] = useState(true);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "UI gallery",
          // The gallery's scheme can differ from the app's, so the header
          // follows the gallery toggle rather than the navigation theme.
          headerStyle: { backgroundColor: colors.background.screen },
          headerTintColor: colors.text.primary,
        }}
      />
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Row label="Dark mode">
          <Switch
            value={scheme === "dark"}
            onValueChange={onToggleScheme}
            accessibilityLabel="Dark mode"
          />
        </Row>

        <Section title="Text styles">
          {(Object.keys(textStyles) as TextStyleName[]).map((name) => (
            <Text key={name} variant={name}>
              {name} ₦12,000.00
            </Text>
          ))}
        </Section>

        <Section title="Text tones">
          {(Object.keys(colors.text) as (keyof typeof colors.text)[]).map(
            (tone) => (
              <View
                key={tone}
                style={
                  tone === "onInverse" ||
                  tone === "onBrandCard" ||
                  tone === "onBrandCardStrong"
                    ? [
                        styles.toneOnDark,
                        {
                          backgroundColor: tone.startsWith("onBrandCard")
                            ? colorSchemes.light.gradient.targetCard[0]
                            : colors.background.inverse,
                        },
                      ]
                    : undefined
                }
              >
                <Text tone={tone}>{tone}</Text>
              </View>
            ),
          )}
        </Section>

        <Section title="Colours">
          {(
            [
              "background",
              "border",
              "accent",
              "action",
              "status",
              "overlay",
            ] as const
          ).map((group) => (
            <View key={group} style={styles.swatchGroup}>
              <Text variant="labelLarge" tone="secondary">
                {group}
              </Text>
              <View style={styles.swatches}>
                {Object.entries(colors[group]).map(([name, value]) => (
                  <View key={name} style={styles.swatchCell}>
                    <View
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: value as string,
                          borderColor: colors.border.default,
                        },
                      ]}
                    />
                    <Text variant="labelSmall" tone="secondary">
                      {name}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </Section>

        <Section title="Icons">
          <View style={styles.swatches}>
            {Object.entries(galleryIcons).map(([name, icon]) => (
              <View key={name} style={styles.swatchCell}>
                <Icon icon={icon} size="lg" />
                <Text variant="labelSmall" tone="secondary">
                  {name}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.row}>
            {(["xs", "sm", "md", "lg", "xl"] as const).map((size) => (
              <Icon key={size} icon={PlusCircle} size={size} tone="brand" />
            ))}
          </View>
        </Section>

        <Section title="Spacing">
          {Object.entries(space)
            .sort(([, a], [, b]) => a - b)
            .map(([step, value]) => (
              <View key={step} style={styles.spaceRow}>
                <Text
                  variant="bodySmall"
                  tone="secondary"
                  style={styles.spaceLabel}
                >
                  {step} · {value}
                </Text>
                <View
                  style={{
                    width: value,
                    height: space[3],
                    backgroundColor: colors.accent.lime,
                  }}
                />
              </View>
            ))}
        </Section>

        <Section title="Radius and shadows">
          <View style={styles.swatches}>
            {Object.entries(radius).map(([name, value]) => (
              <View key={name} style={styles.swatchCell}>
                <View
                  style={[
                    styles.radiusBox,
                    { borderRadius: value, borderColor: colors.border.strong },
                  ]}
                />
                <Text variant="labelSmall" tone="secondary">
                  {name}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.swatches}>
            {Object.entries(shadows).map(([name, value]) => (
              <View key={name} style={styles.swatchCell}>
                <View
                  style={[
                    styles.radiusBox,
                    {
                      backgroundColor: colors.background.card,
                      boxShadow: value,
                    },
                  ]}
                />
                <Text variant="labelSmall" tone="secondary">
                  {name}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <ComponentGallery Section={Section} />

        <Section title="Controls">
          <Row label="Switch">
            <Switch
              value={switchOn}
              onValueChange={setSwitchOn}
              accessibilityLabel="Example switch"
            />
          </Row>
          <Row label="Switch, disabled">
            <Switch
              value
              disabled
              onValueChange={() => {}}
              accessibilityLabel="Disabled example switch"
            />
          </Row>
        </Section>
      </ScrollView>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text variant="titleMedium">{title}</Text>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.background.card,
            borderColor: colors.border.default,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text variant="bodyLarge">{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.screenPadding, gap: layout.sectionGap },
  section: { gap: space[2] },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    padding: layout.cardPadding,
    gap: space[3],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
  },
  toneOnDark: {
    alignSelf: "flex-start",
    paddingHorizontal: space[2],
    borderRadius: radius.sm,
  },
  swatchGroup: { gap: space[2] },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  swatchCell: { width: 72, gap: space[1] },
  swatch: {
    height: 40,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  spaceRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
  spaceLabel: { width: 64 },
  radiusBox: {
    width: 56,
    height: 40,
    borderWidth: 1,
    borderCurve: "continuous",
  },
});
