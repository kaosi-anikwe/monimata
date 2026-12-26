// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Person } from "@monimata/shared-types";

import { errorMessage } from "@/lib/api/errors";
import { Avatar, ListGroup, ListRow, Sheet, Text } from "@/ui";

import { useInvite } from "../api/together";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  plan: { id: string; name: string };
  /** People in the owner's other plans. */
  known: readonly Person[];
  placesLeft: number;
};

/**
 * Who to invite, for an owner who shares another plan already: one of those
 * people, who takes no new place, or someone new, by a link.
 */
export function WhoSheet({
  isPresented,
  onDismiss,
  plan,
  known,
  placesLeft,
}: Props) {
  const invite = useInvite(plan.id, plan.name);
  const pick = (userId: string | null) => {
    if (!invite.isPending) invite.mutate(userId, { onSuccess: onDismiss });
  };
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Who's it for?"
      testID="who"
    >
      <ListGroup>
        {known.map((person) => (
          <ListRow
            key={person.user_id}
            leading={<Avatar name={person.name} size="sm" />}
            title={person.name}
            subtitle="In another of your plans"
            onPress={() => pick(person.user_id)}
            testID={`who-${person.user_id}`}
          />
        ))}
        <ListRow
          title="Someone new"
          subtitle={
            placesLeft > 0
              ? "With a link you send them"
              : "You're already sharing with three people"
          }
          accessory={placesLeft > 0 ? "chevron" : undefined}
          onPress={placesLeft > 0 ? () => pick(null) : undefined}
          testID="who-new"
        />
      </ListGroup>
      {invite.isError ? (
        <Text tone="danger" accessibilityRole="alert">
          {errorMessage(invite.error)}
        </Text>
      ) : null}
    </Sheet>
  );
}
