// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { InvitePreview } from "@monimata/shared-types";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { goTo } from "@/features/onboarding/store";
import { openPlan } from "@/features/plan/switching";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { useHomeBehind } from "@/lib/navigation/useHomeBehind";
import {
  Avatar,
  Button,
  EmptyState,
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useInvitePreview, useJoin } from "../api/together";
import { forgetInvite, keepInvite } from "../pending";

/**
 * An invite to someone's plan, from its link or from an Update: what joining
 * means, before saying yes. Open to anyone; someone who isn't signed in signs
 * up or in first, and comes back to it.
 */
export function JoinScreen() {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const router = useRouter();
  const { code = "" } = useLocalSearchParams<{ code?: string }>();
  useHomeBehind();
  const preview = useInvitePreview(code);
  const missing =
    code === "" ||
    (isApiError(preview.error) && preview.error.kind === "notFound");

  const close = () => {
    forgetInvite();
    router.dismissTo("/");
  };

  return (
    <>
      <Stack.Screen options={stackHeader(colors, "")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: bottom + space[6] },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        testID="join"
      >
        {preview.data && !missing ? (
          <Invite code={code} invite={preview.data} onClose={close} />
        ) : missing ? (
          <EmptyState
            title="This invite doesn't work"
            body="It was cancelled, or its link is incomplete. Ask whoever sent it for a new one."
            action={{ label: "Close", onPress: close }}
          />
        ) : preview.isError ? (
          <EmptyState
            title="The invite didn't load"
            body={errorMessage(preview.error)}
            action={{
              label: "Try again",
              onPress: () => void preview.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading the invite"
            color={colors.text.secondary}
          />
        )}
      </ScrollView>
    </>
  );
}

function Invite({
  code,
  invite,
  onClose,
}: {
  code: string;
  invite: InvitePreview;
  onClose: () => void;
}) {
  const router = useRouter();
  const { plan_name: plan, owner_name: owner, plan_id: joined } = invite;
  const signedIn = useSession((state) => state.status === "signedIn");
  const join = useJoin(code, plan);

  if (joined) {
    return (
      <EmptyState
        title={`You're in “${plan}”`}
        body="You've joined it already."
        action={{
          label: "Open it",
          onPress: () => {
            openPlan(joined);
            onClose();
          },
        }}
      />
    );
  }
  if (invite.state !== "open") {
    const why = {
      used: `Someone has joined with it, and each invite is for one person. Ask ${owner} for another.`,
      expired: `An invite lasts seven days. Ask ${owner} for a new one.`,
      paused: `${owner}'s subscription has ended, so nobody can open “${plan}” for now. Try again once they've renewed.`,
    }[invite.state];
    return (
      <EmptyState
        title={
          invite.state === "paused"
            ? "You can't join just yet"
            : invite.state === "used"
              ? "This invite has been used"
              : "This invite has expired"
        }
        body={why}
        action={{ label: "Close", onPress: onClose }}
      />
    );
  }

  const signIn = (step: "createAccount" | "signIn") => () => {
    keepInvite(code);
    goTo(step);
    router.dismissTo("/onboarding");
  };
  const both = invite.accounts_in_both;

  return (
    <>
      <View style={styles.top}>
        <Avatar name={owner} size="xl" />
        <Text
          variant="headlineSmall"
          accessibilityRole="header"
          style={styles.centred}
        >
          {owner} wants to share “{plan}” with you
        </Text>
      </View>
      <ListGroup>
        <Fact title="You'll plan money together">
          Everyone in it sees and changes the same plan, with all its accounts
          and transactions, and any you add.
        </Fact>
        <Fact title="It's free for you">
          {owner}&apos;s subscription covers it.
        </Fact>
        {both.map((account, i) => (
          <Fact key={i} title={`${account} is already in it`}>
            Joining closes it in your own plan, and its bank alerts go to “
            {plan}”.
          </Fact>
        ))}
      </ListGroup>
      <View style={styles.actions}>
        {join.isError ? (
          <Text tone="danger" accessibilityRole="alert">
            {errorMessage(join.error)}
          </Text>
        ) : null}
        {signedIn ? (
          <>
            <Button
              label={`Join “${plan}”`}
              loading={join.isPending}
              onPress={() => join.mutate()}
              testID="join-yes"
            />
            <Button
              label="Not now"
              variant="secondary"
              disabled={join.isPending}
              onPress={onClose}
              testID="join-no"
            />
          </>
        ) : (
          <>
            <Button
              label="Create an account to join"
              onPress={signIn("createAccount")}
              testID="join-sign-up"
            />
            <Button
              label="I have an account"
              variant="secondary"
              onPress={signIn("signIn")}
              testID="join-sign-in"
            />
          </>
        )}
      </View>
    </>
  );
}

const Fact = ({ title, children }: { title: string; children: ReactNode }) => (
  <ListRow
    title={title}
    subtitle={
      <Text variant="bodyMedium" tone="secondary">
        {children}
      </Text>
    }
  />
);

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    gap: space[6],
  },
  top: { alignItems: "center", gap: space[4] },
  centred: { textAlign: "center" },
  actions: { gap: space[3], marginTop: "auto" },
});
