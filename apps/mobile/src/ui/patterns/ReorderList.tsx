import { Host, List, Section, Text } from "@expo/ui/swift-ui";
import { environment, font } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet } from "react-native";

import { fonts } from "../tokens";
import type { ReorderListProps } from "./ReorderList.types";

/**
 * Rows to put in order, on iOS: SwiftUI's own list in edit mode, with its
 * drag handles, haptics and VoiceOver moves (Q115). Rows move within their
 * section; Android's version (`ReorderList.android.tsx`) does the same.
 */
export function ReorderList({ sections, onMove, testID }: ReorderListProps) {
  return (
    <Host style={styles.host} testID={testID}>
      <List modifiers={[environment("editMode", "active")]}>
        {sections.map((section) => (
          <Section key={section.id} title={section.title}>
            <List.ForEach
              data={section.items}
              keyExtractor={(item) => item.id}
              onMove={(from, destination) => {
                const index = from[0];
                if (index === undefined) return;
                // SwiftUI counts the destination before the row is taken out.
                const to = destination > index ? destination - 1 : destination;
                if (to !== index) onMove(section.id, index, to);
              }}
            >
              {({ item }) => (
                <Text modifiers={[font({ family: fonts.regular, size: 17 })]}>
                  {item.emoji ? `${item.emoji}  ${item.label}` : item.label}
                </Text>
              )}
            </List.ForEach>
          </Section>
        ))}
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({ host: { flex: 1 } });
