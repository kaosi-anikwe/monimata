// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PlanInvite } from "@monimata/shared-types";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text } from "@/ui";

import { shareInvite, useCancelInvite } from "../api/together";
import { dayOf } from "../when";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  plan: { id: string; name: string };
  invite: PlanInvite;
};

/** An invite nobody has used yet: send its link again, or cancel it. */
export function InviteSheet({ isPresented, onDismiss, plan, invite }: Props) {
  const cancel = useCancelInvite(plan.id);
  const { link, name } = invite;
  const until = dayOf(invite.expires_at);
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={name ?? "Invite link"}
      subtitle={
        name
          ? `Invited. They can join until ${until}, from their Updates.`
          : `It lets one person in, until ${until}.`
      }
      footer={
        <>
          {link ? (
            <Button
              label="Share link"
              onPress={() => void shareInvite(plan.name, link)}
              testID="invite-share"
            />
          ) : null}
          <Button
            label="Cancel invite"
            variant="danger"
            loading={cancel.isPending}
            onPress={() => cancel.mutate(invite.id, { onSuccess: onDismiss })}
            testID="invite-cancel"
          />
        </>
      }
      testID="invite"
    >
      {cancel.isError ? (
        <Text tone="danger" accessibilityRole="alert">
          {errorMessage(cancel.error)}
        </Text>
      ) : null}
    </Sheet>
  );
}
