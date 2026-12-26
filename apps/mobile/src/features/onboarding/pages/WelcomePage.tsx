// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Welcome (Figma 50:214): the stage shows the logo and coins above this. */
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, layout, space, Text } from "@/ui";

import { PromptLink } from "../components/PromptLink";
import { Rise } from "../stage/enter";
import { goTo } from "../store";

export function WelcomePage() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.page,
        { paddingBottom: Math.max(insets.bottom, space[4]) + space[1] },
      ]}
    >
      <Rise index={0}>
        <Text variant="displaySmallEmphasized" accessibilityRole="header">
          Every kobo,{"\n"}accounted for.
        </Text>
      </Rise>
      <Rise index={1}>
        <Text variant="bodyLarge" tone="secondary" style={styles.subtitle}>
          Give every naira a job before you spend it.
        </Text>
      </Rise>
      <Rise index={2} style={styles.actions}>
        <Button label="Get Started" onPress={() => goTo("intro")} />
        <PromptLink
          prompt="Already have an account?"
          link="Sign in"
          onPress={() => goTo("signIn")}
        />
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: layout.screenPadding,
  },
  subtitle: { marginTop: space[2] },
  actions: { marginTop: space[8], gap: space[2], alignItems: "stretch" },
});
