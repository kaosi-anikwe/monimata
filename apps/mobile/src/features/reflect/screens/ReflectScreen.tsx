/**
 * The Reflect tab. Its screens come in the Reflect step of the rebuild; until
 * then it shows its title (apps/mobile/CLAUDE.md, "Waiting on later steps").
 */
import { ScrollView, StyleSheet, View } from "react-native";

import { DevLinks } from "@/features/dev-gallery/DevLinks";
import { AddTransactionButton } from "@/features/transactions/components/AddTransactionButton";
import {
  EmptyState,
  FAB_CLEARANCE,
  StatusBarFade,
  Text,
  layout,
  space,
} from "@/ui";

export function ReflectScreen() {
  return (
    <View style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <Text variant="headlineMediumEmphasized" accessibilityRole="header">
          Reflect
        </Text>
        <EmptyState
          title="Nothing here yet"
          body="Your spending and net worth over time show up here."
          framed={false}
        />
        <DevLinks />
      </ScrollView>
      <StatusBarFade />
      <AddTransactionButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    paddingBottom: FAB_CLEARANCE,
    gap: layout.sectionGap,
  },
});
