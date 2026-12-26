// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

import { useForwarding } from "@/features/accounts/api/alerts";
import { fullName } from "@/lib/auth/names";
import { useCurrentUser } from "@/lib/auth/session";
import {
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { EmailSheet } from "../components/EmailSheet";
import { NameSheet } from "../components/NameSheet";
import { PasswordSheet } from "../components/PasswordSheet";

type Opened = "name" | "email" | "password";

/** The user's name, email, password, and the address their alerts go to. */
export function PersonalDetailsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: me } = useCurrentUser();
  const { data: forwarding } = useForwarding();
  const [opened, setOpened] = useState<Opened>("name");
  const [presented, setPresented] = useState(false);
  // Each opening is a new sheet, without what was typed in the last one.
  const [openings, setOpenings] = useState(0);
  const show = (sheet: Opened) => {
    setOpened(sheet);
    setOpenings((n) => n + 1);
    setPresented(true);
  };
  const sheet = (which: Opened) => ({
    key: `${which}-${openings}`,
    isPresented: presented && opened === which,
    onDismiss: () => setPresented(false),
  });
  const { key: nameKey, ...name } = sheet("name");
  const { key: emailKey, ...email } = sheet("email");
  const { key: passwordKey, ...password } = sheet("password");

  return (
    <>
      <Stack.Screen options={stackHeader(colors, "Personal details")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="personal-details"
      >
        {me ? (
          <>
            <ListGroup>
              <ListRow
                title="Name"
                subtitle={
                  me.first_name || me.last_name ? fullName(me) : "Add your name"
                }
                accessory="chevron"
                onPress={() => show("name")}
                testID="details-name"
              />
              <ListRow
                title="Email"
                subtitle={<Address>{me.email}</Address>}
                accessibilityLabel={`Email, ${me.email}`}
                accessory="chevron"
                onPress={() => show("email")}
                testID="details-email"
              />
              <ListRow
                title="Password"
                subtitle="Set a new one"
                accessory="chevron"
                onPress={() => show("password")}
                testID="details-password"
              />
            </ListGroup>
            <ListGroup>
              <ListRow
                title="Forwarding address"
                subtitle={<Address>{forwarding?.address ?? " "}</Address>}
                accessibilityLabel={`Forwarding address, ${forwarding?.address ?? ""}`}
                accessory="chevron"
                onPress={() => router.push("/bank-alerts")}
                testID="details-alerts"
              />
            </ListGroup>
            <Text variant="bodyMedium" tone="secondary">
              Your bank alerts go to this address. It never changes, so your
              Gmail filter keeps working.
            </Text>
          </>
        ) : null}
      </ScrollView>
      {me ? (
        <>
          <NameSheet key={nameKey} {...name} user={me} />
          <EmailSheet key={emailKey} {...email} />
          <PasswordSheet key={passwordKey} {...password} email={me.email} />
        </>
      ) : null}
    </>
  );
}

/**
 * An email address, which has nowhere good to break: a line is filled before
 * the next one starts, where Android would otherwise even them out.
 */
function Address({ children }: { children: string }) {
  return (
    <Text variant="bodyMedium" tone="secondary" textBreakStrategy="simple">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[10],
    gap: space[4],
  },
});
