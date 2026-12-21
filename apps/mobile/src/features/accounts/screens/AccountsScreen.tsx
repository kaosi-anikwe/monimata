/**
 * The Accounts tab. Its screens come in the Accounts step of the rebuild; until
 * then it shows its title (apps/mobile/CLAUDE.md, "Waiting on later steps").
 */
import { ScrollView, StyleSheet } from "react-native";

import { DevLinks } from "@/features/dev-gallery/DevLinks";
import { EmptyState, Text, layout, space } from "@/ui";

export function AccountsScreen() {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <Text variant="headlineMediumEmphasized" accessibilityRole="header">
        Accounts
      </Text>
      <EmptyState
        title="Nothing here yet"
        body="Your accounts and their balances show up here."
        framed={false}
      />
      <DevLinks />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    gap: layout.sectionGap,
  },
});
