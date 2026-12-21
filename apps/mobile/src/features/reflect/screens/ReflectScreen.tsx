/**
 * The Reflect tab. Its screens come in the Reflect step of the rebuild; until
 * then it shows its title (apps/mobile/CLAUDE.md, "Waiting on later steps").
 */
import { ScrollView, StyleSheet } from "react-native";

import { DevLinks } from "@/features/dev-gallery/DevLinks";
import { EmptyState, Text, layout, space } from "@/ui";

export function ReflectScreen() {
  return (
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
  );
}

const styles = StyleSheet.create({
  content: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    gap: layout.sectionGap,
  },
});
