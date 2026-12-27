// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What the pages over the whole app are made of: the lock, and the update. */
import { StyleSheet, View } from "react-native";

import { LOGO_ASPECT, Logo } from "@/features/onboarding/stage/vectors";
import { Text, space, useTheme } from "@/ui";

const LOGO_WIDTH = 120;
const GLOW = 360;

/** The launch screen's green, which the app opens from. */
export function Backdrop() {
  const { welcome } = useTheme().colors.onboarding;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          experimental_backgroundImage: `linear-gradient(180deg, ${welcome[0]} 0%, ${welcome[1]} 100%)`,
        },
      ]}
    />
  );
}

/** The logo in a soft glow, and what the screen says. */
export function Mark({ title, detail }: { title?: string; detail?: string }) {
  const { glow } = useTheme().colors.onboarding;
  return (
    <View style={styles.middle}>
      <View>
        <View
          style={[
            styles.glow,
            {
              experimental_backgroundImage: `radial-gradient(circle closest-side, ${glow[0]} 0%, ${glow[1]} 100%)`,
            },
          ]}
        />
        <Logo width={LOGO_WIDTH} height={LOGO_WIDTH / LOGO_ASPECT} />
      </View>
      {title ? (
        <View style={styles.words}>
          <Text
            variant="titleLargeEmphasized"
            accessibilityRole="header"
            style={styles.center}
          >
            {title}
          </Text>
          {/* Not grey, which is too faint on the green. */}
          {detail ? <Text style={styles.center}>{detail}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[6],
  },
  glow: {
    position: "absolute",
    width: GLOW,
    height: GLOW,
    left: (LOGO_WIDTH - GLOW) / 2,
    top: (LOGO_WIDTH / LOGO_ASPECT - GLOW) / 2,
  },
  words: { gap: space[2] },
  center: { textAlign: "center" },
});
