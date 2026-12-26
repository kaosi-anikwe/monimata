// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  PlanInvite,
  PlanSummary,
  Together,
  TogetherMember,
} from "@monimata/shared-types";
import { Link01 } from "@untitledui/icons/Link01";
import { UserPlus01 } from "@untitledui/icons/UserPlus01";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { useHomeBehind } from "@/lib/navigation/useHomeBehind";
import { usePlans } from "@/lib/plan/plans";
import {
  Avatar,
  Button,
  EmptyState,
  IconTile,
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useInvite, useTogether } from "../api/together";
import { InviteSheet } from "../components/InviteSheet";
import { LeaveSheet } from "../components/LeaveSheet";
import { PersonSheet } from "../components/PersonSheet";
import { WhoSheet } from "../components/WhoSheet";
import { dayOf } from "../when";

/**
 * MoniMata Together (Figma 183:48278), from Plan settings: who's in the plan
 * and, for its owner, inviting people, removing them and handing it over.
 * A member can leave. It opens for a locked plan too, which is when handing it
 * over or leaving matters most.
 */
export function TogetherScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ plan?: string }>();
  const current = useSession((state) => state.planId);
  const planId = params.plan ?? current ?? "";
  const plans = usePlans();
  const plan = plans.data?.find((p) => p.id === planId);
  const together = useTogether(planId);
  useHomeBehind();
  return (
    <>
      <Stack.Screen options={stackHeader(colors, "MoniMata Together")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="together"
      >
        {plan && together.data ? (
          plan.role === "owner" ? (
            <Owning plan={plan} together={together.data} />
          ) : (
            <Belonging plan={plan} together={together.data} />
          )
        ) : together.isError ? (
          <EmptyState
            title="The people in this plan didn't load"
            body={errorMessage(together.error)}
            action={{
              label: "Try again",
              onPress: () => void together.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading who's in this plan"
            color={colors.text.secondary}
          />
        )}
      </ScrollView>
    </>
  );
}

type Props = { plan: PlanSummary; together: Together };

const people = (n: number) =>
  n === 1 ? "one more person" : `${n} more people`;

type Opened =
  | { sheet: "person"; person: TogetherMember }
  | { sheet: "invite"; invite: PlanInvite }
  | { sheet: "who" };

function Owning({ plan, together }: Props) {
  const { members, invites, known, places_left: left } = together;
  const invite = useInvite(plan.id, plan.name);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [shown, setShown] = useState(false);
  // Each opening is a new sheet, and it stays while it closes.
  const [openings, setOpenings] = useState(0);
  const show = (next: Opened) => {
    setOpenings((n) => n + 1);
    setOpened(next);
    setShown(true);
  };
  const close = () => setShown(false);
  const alone = members.length === 1 && invites.length === 0;

  return (
    <>
      {plan.is_locked ? (
        <Said title="Your subscription has ended">
          Nobody can open “{plan.name}” until you renew, or make someone in it
          with their own subscription its owner.
        </Said>
      ) : alone ? (
        <Said title="Plan money together">
          Share “{plan.name}” with a partner or family. Everyone in it sees and
          changes the same plan, with all its accounts and transactions, each
          from their own phone. Your subscription covers them.
        </Said>
      ) : null}

      <ListGroup title="People">
        {members.map((person) => (
          <PersonRow
            key={person.user_id}
            person={person}
            you={person.role === "owner"}
            onPress={
              person.role === "owner"
                ? undefined
                : () => show({ sheet: "person", person })
            }
          />
        ))}
      </ListGroup>

      {invites.length > 0 ? (
        <ListGroup title="Invited">
          {invites.map((waiting) => (
            <ListRow
              key={waiting.id}
              leading={
                waiting.name ? (
                  <Avatar name={waiting.name} size="md" />
                ) : (
                  <IconTile icon={Link01} />
                )
              }
              title={waiting.name ?? "Invite link"}
              subtitle={`Waiting until ${dayOf(waiting.expires_at)}`}
              accessory="chevron"
              onPress={() => show({ sheet: "invite", invite: waiting })}
              testID={`together-invite-${waiting.id}`}
            />
          ))}
        </ListGroup>
      ) : null}

      {plan.is_locked ? null : (
        <View style={styles.invite}>
          {left > 0 || known.length > 0 ? (
            <Button
              label="Invite someone"
              icon={UserPlus01}
              loading={invite.isPending}
              onPress={() =>
                known.length > 0 ? show({ sheet: "who" }) : invite.mutate(null)
              }
              testID="together-invite"
            />
          ) : null}
          <Text variant="bodyMedium" tone="secondary" style={styles.centred}>
            {left > 0
              ? `You can invite ${people(left)}, at no extra cost.`
              : "You're sharing your plans with three people, the most you can."}
          </Text>
          {invite.isError ? (
            <Text tone="danger" accessibilityRole="alert">
              {errorMessage(invite.error)}
            </Text>
          ) : null}
        </View>
      )}

      {opened?.sheet === "person" ? (
        <PersonSheet
          key={openings}
          isPresented={shown}
          onDismiss={close}
          plan={plan}
          person={opened.person}
        />
      ) : null}
      {opened?.sheet === "invite" ? (
        <InviteSheet
          key={openings}
          isPresented={shown}
          onDismiss={close}
          plan={plan}
          invite={opened.invite}
        />
      ) : null}
      {opened?.sheet === "who" ? (
        <WhoSheet
          key={openings}
          isPresented={shown}
          onDismiss={close}
          plan={plan}
          known={known}
          placesLeft={left}
        />
      ) : null}
    </>
  );
}

function Belonging({ plan, together }: Props) {
  const userId = useSession((state) => state.userId);
  const [leaving, setLeaving] = useState(false);
  return (
    <>
      {plan.is_locked ? (
        <Said title={`${plan.owner_name}'s subscription has ended`}>
          Nobody can open “{plan.name}” until {plan.owner_name} renews, or hands
          it over to someone in it with their own subscription.
        </Said>
      ) : null}
      <ListGroup title="People">
        {together.members.map((person) => (
          <PersonRow
            key={person.user_id}
            person={person}
            you={person.user_id === userId}
          />
        ))}
      </ListGroup>
      <ListGroup>
        <ListRow
          title="Leave plan"
          subtitle="The accounts you added are closed in it"
          accessory="chevron"
          onPress={() => setLeaving(true)}
          testID="together-leave"
        />
      </ListGroup>
      <LeaveSheet
        isPresented={leaving}
        onDismiss={() => setLeaving(false)}
        plan={plan}
      />
    </>
  );
}

function PersonRow({
  person,
  you,
  onPress,
}: {
  person: TogetherMember;
  you: boolean;
  onPress?: () => void;
}) {
  return (
    <ListRow
      leading={<Avatar name={person.name} size="md" />}
      title={you ? `${person.name} (you)` : person.name}
      subtitle={
        person.role === "owner" ? "Owner" : `Joined ${dayOf(person.joined_at)}`
      }
      accessory={onPress ? "chevron" : undefined}
      onPress={onPress}
      testID={`together-${person.user_id}`}
    />
  );
}

function Said({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.said}>
      <Text variant="headlineSmall" accessibilityRole="header">
        {title}
      </Text>
      <Text>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[10],
    gap: space[6],
  },
  said: { gap: space[3] },
  invite: { gap: space[3] },
  centred: { textAlign: "center" },
});
