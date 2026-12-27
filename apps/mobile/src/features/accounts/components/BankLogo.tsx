// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Bank } from "@untitledui/icons/Bank";
import { Wallet02 } from "@untitledui/icons/Wallet02";
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { apiUrl } from "@/lib/config";
import { IconTile, Text, radius, sizes, useLeadingTile, useTheme } from "@/ui";

type Props = {
  /** The API's logo path, or null without one. */
  logoUrl?: string | null;
  /** The bank's name, for its lettered tile. */
  institution: string;
  cash?: boolean;
};

/**
 * A bank's logo, cached on disk by expo-image, so each one loads once
 * per phone. The logos are full circles, drawn as they are. A bank without one
 * gets a tile with its first letters; cash gets a wallet. Decorative: the row it sits in names the account.
 */
export function BankLogo({ logoUrl, institution, cash = false }: Props) {
  const { colors } = useTheme();
  const inRow = useLeadingTile();
  const [failed, setFailed] = useState(false);
  if (cash) return <IconTile icon={Wallet02} />;
  if (logoUrl && !failed) {
    return (
      <View style={[styles.logo, inRow]}>
        <Image
          source={{ uri: `${apiUrl}${logoUrl}` }}
          cachePolicy="disk"
          contentFit="contain"
          onError={() => setFailed(true)}
          accessible={false}
          style={StyleSheet.absoluteFill}
          testID="bank-logo"
        />
      </View>
    );
  }
  const letters = lettersOf(institution);
  if (!letters) return <IconTile icon={Bank} />;
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.tile,
        { backgroundColor: colors.background.subtle },
        inRow,
      ]}
    >
      <Text variant="labelLarge" maxFontSizeMultiplier={1.2}>
        {letters}
      </Text>
    </View>
  );
}

/** "Access Bank" → "AB", "GTBank" → "GT". */
export function lettersOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const styles = StyleSheet.create({
  logo: { width: sizes.iconTile, height: sizes.iconTile },
  tile: {
    width: sizes.iconTile,
    height: sizes.iconTile,
    borderRadius: radius.sm,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
