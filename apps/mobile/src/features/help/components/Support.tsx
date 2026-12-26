// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Help } from "@monimata/shared-types";
import { Mail01 } from "@untitledui/icons/Mail01";
import { StyleSheet, View } from "react-native";

import {
  Button,
  Card,
  DisclosureRow,
  Icon,
  ListGroup,
  space,
  Text,
} from "@/ui";

import { Blocks } from "./Blocks";

/** Writing to the team, and what people ask most. */
export function Support({
  questions,
  onWrite,
}: Partial<Pick<Help, "questions">> & { onWrite: () => void }) {
  return (
    <>
      <Card style={styles.card}>
        <View style={styles.title}>
          <Icon icon={Mail01} size="md" tone="brand" />
          <Text
            variant="titleMedium"
            accessibilityRole="header"
            style={styles.flex}
          >
            Need a hand?
          </Text>
        </View>
        <Text tone="secondary">
          Tell us what you&apos;re trying to do, and we&apos;ll reply by email.
        </Text>
        <Button label="Email support" onPress={onWrite} testID="help-support" />
      </Card>
      {questions && questions.length > 0 ? (
        <ListGroup title="FAQs">
          {questions.map(({ id, question, answer }) => (
            <DisclosureRow key={id} title={question} testID={`question-${id}`}>
              <Blocks blocks={answer} size="bodyMedium" />
            </DisclosureRow>
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3] },
  title: { flexDirection: "row", alignItems: "center", gap: space[2.5] },
  flex: { flex: 1 },
});
