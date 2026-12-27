// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Subscription, from Profile: what the user has, when it renews or ends, and
 * the way to change it. The store takes the money, so cancelling and paying
 * another way are done there.
 */
import { useQuery } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import {
  usePlanOptions,
  yearlySaving,
} from "@/features/onboarding/api/offerings";
import { errorMessage } from "@/lib/api/errors";
import { subscriptionQuery } from "@/lib/auth/gateway";
import { recheckAccess } from "@/lib/auth/session";
import type { Subscription } from "@/lib/auth/types";
import { usePlans } from "@/lib/plan/plans";
import {
  buy,
  PurchaseCancelled,
  purchaseErrorMessage,
  type Billing,
} from "@/lib/purchases/purchases";
import {
  billingOf,
  dayOf,
  openStore,
  storeOf,
} from "@/lib/purchases/subscription";
import { queryClient } from "@/lib/query/queryClient";
import {
  Button,
  layout,
  ListGroup,
  ListRow,
  space,
  stackHeader,
  Text,
  useTheme,
} from "@/ui";

const NAMES: Record<Billing, string> = { yearly: "Yearly", monthly: "Monthly" };
const PER: Record<Billing, string> = { yearly: "a year", monthly: "a month" };

/** How often to ask the hub for a change before leaving it to the next look. */
const CHANGE_TRIES = 3;
const CHANGE_GAP_MS = 1500;

/** The hub has asked RevenueCat again: shows what it was told. */
const told = () =>
  queryClient.invalidateQueries({ queryKey: subscriptionQuery.queryKey });

export function SubscriptionScreen() {
  const { colors } = useTheme();
  const { data, isError, refetch } = useQuery({
    ...subscriptionQuery,
    staleTime: 0,
  });
  // Whatever they did in the store shows when they're back.
  useEffect(() => {
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void recheckAccess()
          .then(told)
          .catch(() => {});
      }
    });
    return () => app.remove();
  }, []);
  return (
    <>
      <Stack.Screen options={stackHeader(colors, "Subscription")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="subscription"
      >
        {data ? (
          data.active ? (
            <Own subscription={data} />
          ) : (
            <Covered />
          )
        ) : isError ? (
          <>
            <Text>We couldn&apos;t load your subscription.</Text>
            <Button label="Try again" onPress={() => void refetch()} />
          </>
        ) : (
          <ActivityIndicator accessibilityLabel="Loading your subscription" />
        )}
      </ScrollView>
    </>
  );
}

function Own({ subscription }: { subscription: Subscription }) {
  const { product_id, will_renew, billing_issue } = subscription;
  const store = storeOf(subscription);
  const billing = billingOf(subscription);
  const trial = subscription.period_type === "trial";
  const day = dayOf(new Date(subscription.access_until ?? 0));
  const options = usePlanOptions().data ?? [];
  const price = (of: Billing) => {
    const option = options.find((each) => each.billing === of);
    return option ? `${option.price} ${PER[of]}` : null;
  };
  const after = trial && will_renew && billing ? price(billing) : null;
  const says = billing_issue
    ? `${store?.name ?? "The store"} couldn't take your payment. Fix it by ${day} to keep your plans open.`
    : !will_renew
      ? "You've cancelled, so you won't be charged again. When it ends your plans lock, and everything in them stays as you left it."
      : trial
        ? `You'll be charged when your free trial ends. Cancel at least 24 hours before, and you pay nothing.`
        : null;

  return (
    <>
      <ListGroup>
        {billing ? <Fact title="Billing" value={NAMES[billing]} /> : null}
        <Fact
          title={
            billing_issue
              ? "Pay by"
              : trial
                ? "Free trial ends"
                : will_renew
                  ? "Renews"
                  : "Ends"
          }
          value={day}
        />
        {after ? <Fact title="Then" value={after} /> : null}
      </ListGroup>
      {says ? (
        <Text tone={billing_issue ? "danger" : "secondary"}>{says}</Text>
      ) : null}
      <ListGroup>
        {/* The App Store changes it on its own page, like cancelling. */}
        {Platform.OS === "android" &&
        subscription.store === "play_store" &&
        will_renew &&
        billing &&
        product_id ? (
          <ChangeRow from={billing} product={product_id} day={day} />
        ) : null}
        {store ? (
          <ListRow
            title={
              billing_issue
                ? "Fix your payment"
                : will_renew
                  ? `Manage in ${store.name}`
                  : "Subscribe again"
            }
            subtitle={
              billing_issue || !will_renew
                ? `In ${store.name}`
                : subscription.store === "app_store"
                  ? "Cancel, or change between monthly and yearly"
                  : "Cancel, or pay another way"
            }
            accessory="external"
            onPress={() => openStore(store)}
            testID="subscription-manage"
          />
        ) : null}
      </ListGroup>
    </>
  );
}

/** Monthly to yearly, or back. The store's own sheet asks them to confirm. */
function ChangeRow({
  from,
  product,
  day,
}: {
  from: Billing;
  product: string;
  day: string;
}) {
  const to: Billing = from === "yearly" ? "monthly" : "yearly";
  const options = usePlanOptions().data ?? [];
  const option = options.find((each) => each.billing === to);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!option) return null;
  const saving = to === "yearly" ? yearlySaving(options) : null;

  async function change() {
    if (!option || busy) return;
    setMessage(null);
    setBusy(true);
    try {
      await buy(option, product);
    } catch (error) {
      if (!(error instanceof PurchaseCancelled)) {
        setMessage(purchaseErrorMessage(error));
      }
      setBusy(false);
      return;
    }
    try {
      for (let attempt = 1; attempt <= CHANGE_TRIES; attempt += 1) {
        await recheckAccess();
        await told();
        if (
          billingOf(queryClient.getQueryData(subscriptionQuery.queryKey)) === to
        ) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, CHANGE_GAP_MS));
      }
    } catch (error) {
      setMessage(errorMessage(error));
    }
    setBusy(false);
  }

  return (
    <ListRow
      title={`Change to ${to}`}
      subtitle={
        message ??
        `${option.price} ${PER[to]}${saving ? `, saving ${saving}%` : ""}. You pay nothing until ${day}.`
      }
      trailing={
        busy ? <ActivityIndicator accessibilityLabel="Changing" /> : undefined
      }
      onPress={busy ? undefined : () => void change()}
      testID="subscription-change"
    />
  );
}

/** In the app on someone else's subscription. */
function Covered() {
  const router = useRouter();
  const plans = usePlans().data ?? [];
  const names = [
    ...new Set(
      plans
        .filter((plan) => plan.role === "member" && !plan.is_locked)
        .map((plan) => plan.owner_name),
    ),
  ];
  return (
    <View style={styles.covered}>
      <Text>
        {names.length === 1
          ? `${names[0]}'s subscription covers the plan you share, so you pay nothing. For plans of your own, you need your own.`
          : "The plans you share are covered by their owners' subscriptions, so you pay nothing. For plans of your own, you need your own."}
      </Text>
      <Button
        label="Subscribe"
        onPress={() => router.push("/subscribe")}
        testID="subscription-subscribe"
      />
    </View>
  );
}

function Fact({ title, value }: { title: string; value: string }) {
  return (
    <ListRow
      title={title}
      trailing={<Text tone="secondary">{value}</Text>}
      accessibilityLabel={`${title}, ${value}`}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[4],
    paddingBottom: space[10],
    gap: space[6],
  },
  covered: { gap: space[6] },
});
