// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { TogetherMember } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Button, ListGroup, ListRow, Sheet, Text, space } from "@/ui";

import { useHandOver, useRemoveMember } from "../api/together";
import { dayOf } from "../when";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  plan: { id: string; name: string };
  person: TogetherMember;
};

const OWNING = {
  yes: "Their subscription then covers everyone",
  needs_subscription: "They need their own subscription first",
  too_many_people: "They'd be sharing with more than three people",
} as const;

/**
 * What an owner can do about someone in the plan: hand it over to them, or
 * remove them. Each says what it changes before it's done. Give it a new `key`
 * when it opens.
 */
export function PersonSheet({ isPresented, onDismiss, plan, person }: Props) {
  const [asking, setAsking] = useState<"owner" | "remove" | null>(null);
  const handOver = useHandOver(plan.id);
  const remove = useRemoveMember(plan.id);
  const error = handOver.error ?? remove.error;
  const canOwn = person.take_over === "yes";
  const { name } = person;

  const failed = error ? (
    <Text tone="danger" accessibilityRole="alert">
      {errorMessage(error)}
    </Text>
  ) : null;

  if (asking === "owner") {
    return (
      <Sheet
        isPresented={isPresented}
        onDismiss={onDismiss}
        title={`Make ${name} the owner?`}
        footer={
          <Button
            label={`Hand it to ${name}`}
            loading={handOver.isPending}
            onPress={() =>
              handOver.mutate(person.user_id, { onSuccess: onDismiss })
            }
            testID="person-owner-confirm"
          />
        }
        testID="person-owner"
      >
        <View style={styles.body}>
          <Text>
            {name} decides who&apos;s in “{plan.name}” from then on, and is the
            only one who can rename it, start it fresh or delete it.
          </Text>
          <Text>
            Their subscription covers the plan, and you stay in it. Only they
            can hand it back.
          </Text>
          {failed}
        </View>
      </Sheet>
    );
  }
  if (asking === "remove") {
    return (
      <Sheet
        isPresented={isPresented}
        onDismiss={onDismiss}
        title={`Remove ${name}?`}
        footer={
          <Button
            label={`Remove ${name}`}
            variant="danger"
            loading={remove.isPending}
            onPress={() =>
              remove.mutate(person.user_id, { onSuccess: onDismiss })
            }
            testID="person-remove-confirm"
          />
        }
        testID="person-remove"
      >
        <View style={styles.body}>
          <Text>They can no longer open “{plan.name}”.</Text>
          <Text>
            The accounts they added are closed, and stop updating. The
            transactions in them stay.
          </Text>
          {failed}
        </View>
      </Sheet>
    );
  }
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={name}
      subtitle={`Joined ${dayOf(person.joined_at)}`}
      testID="person"
    >
      <ListGroup>
        <ListRow
          title="Make them the owner"
          subtitle={OWNING[person.take_over ?? "needs_subscription"]}
          accessory={canOwn ? "chevron" : undefined}
          onPress={canOwn ? () => setAsking("owner") : undefined}
          testID="person-make-owner"
        />
        <ListRow
          title="Remove from this plan"
          accessory="chevron"
          onPress={() => setAsking("remove")}
          testID="person-take-out"
        />
      </ListGroup>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space[3] } });
