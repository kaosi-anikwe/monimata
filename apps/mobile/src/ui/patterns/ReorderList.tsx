// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Host, List, Section, Text } from "@expo/ui/swift-ui";
import {
  environment,
  font,
  listRowBackground,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { fonts } from "../tokens";
import type { ReorderListProps } from "./ReorderList.types";

/**
 * Rows to put in order, on iOS: SwiftUI's own list in edit mode, with its
 * drag handles, haptics and VoiceOver moves. Rows move within their
 * section; Android's version (`ReorderList.android.tsx`) does the same.
 */
export function ReorderList({ sections, onMove, testID }: ReorderListProps) {
  const { colors } = useTheme();
  return (
    <Host style={styles.host} testID={testID}>
      <List
        modifiers={[
          environment("editMode", "active"),
          // The screen's own colour shows behind the rows.
          scrollContentBackground("hidden"),
        ]}
      >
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
                <Text
                  modifiers={[
                    font({ family: fonts.regular, size: 17 }),
                    listRowBackground(colors.background.container),
                  ]}
                >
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
