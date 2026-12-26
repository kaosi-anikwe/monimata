// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, AccountType } from "@monimata/shared-types";
import { Check } from "@untitledui/icons/Check";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInUp, ZoomIn } from "react-native-reanimated";

import { CurrencySheet } from "@/features/onboarding";
import { openPlan } from "@/features/plan/switching";
import { TransactionSnackbar } from "@/features/transactions/components/AddTransactionButton";
import { errorMessage } from "@/lib/api/errors";
import { MILLIUNITS, parseAmount, typedAmount } from "@/lib/money/format";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { usePlans } from "@/lib/plan/plans";
import {
  Amount,
  AmountField,
  Button,
  ChipGroup,
  Icon,
  KeyboardScrollView,
  SelectField,
  Text,
  TextField,
  layout,
  motion,
  radius,
  space,
  stackHeader,
  successFeedback,
  useTheme,
} from "@/ui";

import { useCreateAccount } from "../api/accounts";
import { useUploadStatement } from "../api/statements";
import { BankLogo } from "../components/BankLogo";

type Params = {
  kind?: "bank" | "cash" | "other";
  slug?: string;
  institution?: string;
  logo?: string;
  /** "1" when adding an account that alerts are waiting for. */
  fromAlerts?: string;
  /** The digits those alerts show, when the bank's alerts carry any. */
  last4?: string;
  /** The balance before the first waiting alert, in milliunits. */
  startBalance?: string;
};

/** A minus stays, so the form asks for another amount instead of dropping it. */
function startingText(balance: number): string {
  return balance < 0 ? String(balance / MILLIUNITS) : typedAmount(balance);
}

const BANK_TYPES = [
  { value: "savings", label: "Savings" },
  { value: "current", label: "Current" },
] as const;

/**
 * Add account's form (Figma 115:31489, 115:31522): a nickname,
 * the account number for a bank MoniMata reads, savings or current, the
 * currency (the plan's) and the balance today. Then "Account added"
 * (Figma 160:45623).
 */
export function AccountFormScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<Params>();
  const kind = params.kind ?? "cash";
  const institution = params.institution ?? "";
  const planCurrency = usePlanCurrency();
  const create = useCreateAccount();

  const [name, setName] = useState(kind === "cash" ? "Cash" : institution);
  const [number, setNumber] = useState("");
  const [type, setType] = useState<AccountType>(
    kind === "cash" ? "cash" : "savings",
  );
  const [currency, setCurrency] = useState(planCurrency);
  const [picking, setPicking] = useState(false);
  // Held alerts that carried a balance say what the account held before
  // them, so the account starts there and they arrive as its history.
  const fromAlerts = params.fromAlerts === "1";
  const started =
    fromAlerts &&
    params.startBalance !== undefined &&
    params.startBalance !== "";
  const [balanceText, setBalanceText] = useState(() =>
    started ? startingText(Number(params.startBalance)) : "",
  );
  const [added, setAdded] = useState<Account | null>(null);

  const balance = balanceText.trim() ? parseAmount(balanceText, currency) : 0;
  const foreign = currency !== planCurrency;
  const { data: plans } = usePlans();
  const itsPlan = foreign
    ? plans?.find((plan) => plan.currency === currency && !plan.is_locked)
    : undefined;
  const tenDigits = /^\d{10}$/.test(number);
  const matchesAlerts = !params.last4 || number.endsWith(params.last4);
  const numberOk = kind !== "bank" || (tenDigits && matchesAlerts);
  const ready = name.trim() !== "" && numberOk && balance !== null && !foreign;

  const save = () => {
    if (!ready || balance === null) return;
    create.mutate(
      {
        name: name.trim(),
        account_type: type,
        currency,
        balance,
        bank_slug: kind === "bank" ? params.slug : undefined,
        institution: kind === "other" ? institution : undefined,
        account_number: kind === "bank" ? number : undefined,
        from_alerts: fromAlerts,
      },
      { onSuccess: setAdded },
    );
  };

  if (added) {
    return (
      <AccountAdded
        account={added}
        onDone={() => router.back()}
        onSetUpAlerts={() => router.replace("/bank-alerts")}
        onOpen={() =>
          router.replace({
            pathname: "/account/[id]",
            params: { id: added.id },
          })
        }
      />
    );
  }

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={stackHeader(
          colors,
          kind === "cash" ? "Add cash" : `Add ${institution}`,
        )}
      />
      <KeyboardScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <BankLogo
            logoUrl={params.logo || null}
            institution={institution || "Cash"}
            cash={kind === "cash"}
          />
          <Text tone="secondary" style={styles.flex}>
            {kind === "bank"
              ? "MoniMata finds this account's forwarded alerts by its number."
              : kind === "other"
                ? "MoniMata can't read this bank's alerts yet, so you'll update it yourself."
                : "For money in your wallet or at home. You'll update it yourself."}
          </Text>
        </View>
        <TextField
          label="Nickname"
          value={name}
          onChangeText={setName}
          maxLength={60}
          autoCapitalize="words"
          testID="account-form-name"
        />
        {kind === "bank" ? (
          <TextField
            label="Account number"
            value={number}
            onChangeText={(t) => setNumber(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
            maxLength={10}
            error={
              !number || numberOk
                ? undefined
                : !tenDigits
                  ? "Account numbers have 10 digits"
                  : `The alerts are for an account ending in ${params.last4}`
            }
            testID="account-form-number"
          />
        ) : null}
        {kind !== "cash" ? (
          <ChipGroup
            label="Account type"
            options={BANK_TYPES}
            value={type}
            onChange={setType}
            appearance="tint"
          />
        ) : null}
        <SelectField
          label="Currency"
          value={currency}
          onPress={() => setPicking(true)}
          error={
            foreign
              ? `This plan is in ${planCurrency}. A ${currency} account goes in a plan of its own.`
              : undefined
          }
          testID="account-form-currency"
        />
        {foreign ? (
          <Button
            label={
              itsPlan
                ? `Switch to ${itsPlan.name}`
                : `Open a plan in ${currency}`
            }
            size="md"
            variant="secondary"
            onPress={() => {
              // Either way the form stays, and the account can be added.
              if (itsPlan) openPlan(itsPlan.id);
              else router.push({ pathname: "/new-plan", params: { currency } });
            }}
            testID="account-form-other-plan"
          />
        ) : null}
        <AmountField
          label={started ? "Starting balance" : "Balance today"}
          value={balanceText}
          onChangeText={setBalanceText}
          placeholder="0"
          error={balance === null ? "Type an amount, like 25000" : undefined}
          testID="account-form-balance"
        />
        <Text variant="bodyMedium" tone="secondary">
          {started
            ? "What the account held before the waiting alerts, worked out from the first one. They come in after it."
            : fromAlerts
              ? "Use the balance your bank app shows now. The waiting alerts come in as history."
              : "Use the balance your bank app or wallet shows now. It goes to Ready to Assign."}
        </Text>
        {create.isError ? (
          <Text tone="danger" accessibilityLiveRegion="polite">
            {errorMessage(create.error)}
          </Text>
        ) : null}
        <Button
          label="Add account"
          onPress={save}
          disabled={!ready}
          loading={create.isPending}
          testID="account-form-save"
        />
      </KeyboardScrollView>
      <CurrencySheet
        isPresented={picking}
        onDismiss={() => setPicking(false)}
        selected={currency}
        onPick={setCurrency}
        title="Account currency"
        subtitle={`This plan is in ${planCurrency}.`}
      />
      <TransactionSnackbar />
    </View>
  );
}

/** "Account added" (Figma 160:45623): the tick pops in, the money's place. */
function AccountAdded({
  account,
  onDone,
  onOpen,
  onSetUpAlerts,
}: {
  account: Account;
  onDone: () => void;
  onOpen: () => void;
  onSetUpAlerts: () => void;
}) {
  // A bank MoniMata reads, before any alerts are forwarded: setting them up
  // is the next thing to do, so it takes the main button.
  const askAlerts = account.alerts?.state === "not_set_up";
  const { colors } = useTheme();
  // Its account's page then says how the reading goes.
  const statement = useUploadStatement(account.id);
  const [problem, setProblem] = useState<string | null>(null);
  const upload = async () => {
    setProblem(null);
    try {
      if (await statement.pickAndSend()) onOpen();
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };
  useEffect(() => {
    const timer = setTimeout(successFeedback, motion.duration.base);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View
      style={[
        styles.screen,
        styles.added,
        { backgroundColor: colors.background.screen },
      ]}
      testID="account-added"
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.addedBody}>
        <Animated.View
          entering={ZoomIn.duration(motion.duration.slow).springify()}
          style={[styles.tick, { backgroundColor: colors.status.positiveFill }]}
        >
          <Icon icon={Check} size="xl" color={colors.text.onAccent} />
        </Animated.View>
        <Animated.View
          entering={FadeInUp.delay(motion.duration.fast).duration(
            motion.duration.base,
          )}
          style={styles.addedText}
        >
          <Text
            variant="headlineSmall"
            accessibilityRole="header"
            style={styles.center}
          >
            Account added
          </Text>
          <Text tone="secondary" style={styles.center}>
            {account.name} ·{" "}
            <Amount
              amount={account.balance}
              currency={account.currency}
              variant="bodyLarge"
              tone="secondary"
            />{" "}
            {account.balance === 0
              ? "to start with."
              : "is now in Ready to Assign."}
          </Text>
        </Animated.View>
      </View>
      <Animated.View
        entering={FadeIn.delay(motion.duration.base)}
        style={styles.addedActions}
      >
        {problem ? (
          <Text
            tone="danger"
            accessibilityLiveRegion="polite"
            style={styles.center}
          >
            {problem}
          </Text>
        ) : null}
        {askAlerts ? (
          <Button
            label="Set up alerts"
            onPress={onSetUpAlerts}
            testID="account-added-alerts"
          />
        ) : (
          <Button label="Done" onPress={onDone} testID="account-added-done" />
        )}
        {account.reads_statements ? (
          <Button
            label="Upload statement"
            variant="secondary"
            onPress={() => void upload()}
            loading={statement.isSending}
            testID="account-added-statement"
          />
        ) : askAlerts ? null : (
          <Button
            label="Open account"
            variant="secondary"
            onPress={onOpen}
            testID="account-added-open"
          />
        )}
        {askAlerts ? (
          <Button
            label="Not now"
            variant="secondary"
            onPress={onDone}
            testID="account-added-done"
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

const TICK = 80;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: space[4],
  },
  intro: { flexDirection: "row", alignItems: "center", gap: space[3] },
  flex: { flex: 1 },
  added: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    paddingBottom: space[10],
  },
  addedBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[6],
  },
  tick: {
    width: TICK,
    height: TICK,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  addedText: { gap: space[2], alignItems: "center" },
  center: { textAlign: "center" },
  addedActions: { gap: space[3] },
});
