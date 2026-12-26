// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { CurrencySheet } from "@/features/onboarding";
import { errorMessage } from "@/lib/api/errors";
import { useHasOwnAccess, useSession } from "@/lib/auth/session";
import { currency, currencyLabel } from "@/lib/money/currencies";
import { usePlans } from "@/lib/plan/plans";
import {
  Button,
  KeyboardScrollView,
  OptionRow,
  SelectField,
  Text,
  TextField,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useCreatePlan } from "../api/plan";
import { openPlan } from "../switching";

type Params = {
  /** The currency of the account it's for, whose form is under this page. */
  currency?: string;
  /** "1" when it's for a currency other than the open plan's, still to pick. */
  another?: string;
};

/** As long as Plan settings lets it be. */
const NAME_MAX = 50;

/**
 * One more plan: its name, its currency, and whether it starts with the
 * categories of the plan that's open or with a basic set. It opens once made,
 * and the user is back at the account it was for, if there was one.
 */
export function NewPlanScreen() {
  const { colors } = useTheme();
  const subscribed = useHasOwnAccess();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "New plan")} />
      {subscribed ? <Form /> : <NeedsSubscription />}
    </View>
  );
}

/**
 * For someone in the app on another's subscription, which covers the plan
 * that's shared with them and no plan of their own.
 */
function NeedsSubscription() {
  const router = useRouter();
  const shared = usePlans().data?.find(
    (plan) => plan.role === "member" && !plan.is_locked,
  );
  return (
    <View style={styles.content}>
      <Text variant="headlineSmall" accessibilityRole="header">
        A plan of your own needs a subscription
      </Text>
      {shared ? (
        <Text>
          “{shared.name}” is free for you, because {shared.owner_name}&apos;s
          subscription covers it. That one stays free whether or not you
          subscribe.
        </Text>
      ) : null}
      <Button
        label="See the price"
        onPress={() => router.push("/subscribe")}
        testID="new-plan-subscribe"
      />
    </View>
  );
}

function Form() {
  const router = useRouter();
  const params = useLocalSearchParams<Params>();
  // The plan it was opened from: the new one is current as the page leaves.
  const planId = useSession((state) => state.planId);
  const current = usePlans().data?.find((p) => p.id === planId);
  const [plan, setPlan] = useState(current);
  if (!plan && current) setPlan(current);
  const create = useCreatePlan();

  const [name, setName] = useState("");
  // Null until one is picked: the open plan's, unless another was asked for.
  const [picked, setPicked] = useState<string | null>(params.currency ?? null);
  const code = picked ?? (params.another ? null : (plan?.currency ?? null));
  const [picking, setPicking] = useState(false);
  const [copy, setCopy] = useState(true);
  const ready = name.trim() !== "" && code !== null && plan !== undefined;

  const save = () => {
    if (!ready || create.isPending) return;
    create.mutate(
      {
        name: name.trim(),
        currency: code,
        categories_from: copy ? plan.id : null,
      },
      {
        onSuccess: (made) => {
          openPlan(made.id, `${made.name} is ready`);
          if (params.currency) router.back();
          else router.dismissTo("/");
        },
      },
    );
  };

  return (
    <>
      <KeyboardScrollView contentContainerStyle={styles.content}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          autoFocus
          autoCapitalize="sentences"
          returnKeyType="done"
          testID="new-plan-name"
        />
        <SelectField
          label="Currency"
          value={code ? currencyLabel(currency(code)) : undefined}
          placeholder="Choose a currency"
          onPress={() => setPicking(true)}
          testID="new-plan-currency"
        />
        <View style={styles.start} accessibilityRole="radiogroup">
          <Text variant="titleMedium" accessibilityRole="header">
            Categories
          </Text>
          <OptionRow
            role="radio"
            label={plan ? `Same as ${plan.name}` : "Same as this plan"}
            description="Without its targets and money"
            selected={copy}
            onPress={() => setCopy(true)}
            testID="new-plan-copy"
          />
          <OptionRow
            role="radio"
            label="A basic set"
            description="Rent, food, transport, savings and other common ones"
            selected={!copy}
            onPress={() => setCopy(false)}
            testID="new-plan-basic"
          />
        </View>
        {create.isError ? (
          <Text tone="danger" accessibilityLiveRegion="polite">
            {errorMessage(create.error)}
          </Text>
        ) : null}
        <Button
          label="Create plan"
          onPress={save}
          disabled={!ready}
          loading={create.isPending}
          testID="new-plan-save"
        />
      </KeyboardScrollView>
      <CurrencySheet
        isPresented={picking}
        onDismiss={() => setPicking(false)}
        selected={code ?? ""}
        onPick={setPicked}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: space[4],
  },
  start: { gap: space[2.5], paddingVertical: space[2] },
});
