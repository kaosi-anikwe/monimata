// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The paywall (Figma 74:19163, "O15 — Trial paywall"). A new account comes
 * here from Create account; nothing in the app works without a trial
 * or subscription, so its plan is created only once the trial starts.
 *
 * The same page is the lock screen for a user whose trial or subscription
 * has ended, with "Sign out" where Figma has ✕. A user who has had the
 * trial sees the plans without it.
 *
 * Someone whose only plan was shared with them comes here when its owner's
 * subscription ends, and is told that. From in the app (`onClose`), they come
 * for a plan of their own.
 *
 * Prices and the trial's length come from the store through RevenueCat
 *; the reminder before the trial ends is emailed by the auth hub
 *, two days before it ends.
 */
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { errorMessage } from "@/lib/api/errors";
import {
  SignOutSheet,
  useSignOut,
} from "@/features/transactions/components/SignOutSheet";
import { subscriptionQuery } from "@/lib/auth/gateway";
import { hasOwnAccess, recheckAccess, useSession } from "@/lib/auth/session";
import { legalUrls } from "@/lib/config";
import { usePlans } from "@/lib/plan/plans";
import {
  buy,
  PurchaseCancelled,
  purchaseErrorMessage,
  purchasesAvailable,
  restore,
  type PlanOption,
} from "@/lib/purchases/purchases";
import { openStore, storeOf } from "@/lib/purchases/subscription";
import { Button, layout, motion, radius, space, Text, useTheme } from "@/ui";

import { PageHeading } from "../components/PageHeading";
import { useHadAccess, useOfferKnown, usePlanOptions } from "../api/offerings";
import { FormMessage } from "../components/FormMessage";
import { PlansSheet } from "../sheets/PlansSheet";
import { SignedInAs } from "../components/SignedInAs";
import { BellIcon, StarIcon, UnlockIcon } from "../components/TimelineIcons";
import { confirmSuccess } from "../confirm";
import { continueWithAccess } from "../finish";
import { Enter, SlideMotionProvider } from "../intro/motion";
import { Rise, usePageMotion } from "../stage/enter";
import { springs } from "../stage/poses";
import { useOnboarding } from "../store";

/** Figma: the title starts 58 pt under the status bar; ✕ sits 15 pt under it. */
const TITLE_TOP = 58;
const CLOSE_TOP = 15;

const STORE_NAME = Platform.OS === "ios" ? "App Store" : "Google Play";

const BENEFITS =
  "Get unlimited accounts and categories, Targets, Spotlight, Reflect and MoniMata Together.";

/** How often to ask the hub after a purchase before giving up for now. */
const CONFIRM_TRIES = 3;
const CONFIRM_GAP_MS = 1500;

type Busy = "buy" | "restore" | null;

type Props = {
  /** Someone in the app came to it by choice, and can go back. */
  onClose?: () => void;
  /** The locked plan of their own they came to open. */
  opens?: string;
};

export function PaywallPage({ onClose, opens }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Had a trial or subscription before: this is the lock screen, not a
  // first offer, and there's no second trial.
  const lapsed = useHadAccess();
  const known = useOfferKnown();
  // The store is still trying to take the last payment.
  const { data: subscription } = useQuery(subscriptionQuery);
  const unpaid =
    subscription?.billing_issue && !subscription.active
      ? storeOf(subscription)
      : null;
  // Part way through onboarding (answers on this phone): no way out but on
  //. Anyone else can sign out instead.
  const onboarding = useOnboarding((state) => state.template !== null);
  const billing = useOnboarding((state) => state.billing);
  const available = purchasesAvailable();
  const options = usePlanOptions();
  const option =
    options.data?.find((o) => o.billing === billing) ?? options.data?.[0];
  const trialDays = option?.trialDays ?? null;

  // Locked out by someone else's subscription, not their own.
  const planId = useSession((state) => state.planId);
  const plans = usePlans().data ?? [];
  const lost = onClose
    ? undefined
    : plans.find(
        (plan) =>
          plan.id === planId && plan.role === "member" && plan.is_locked,
      );
  const own = plans.find((plan) => plan.role === "owner");
  const handing = onClose
    ? undefined
    : plans.find((plan) => plan.role === "owner" && plan.member_count > 1);

  const [busy, setBusy] = useState<Busy>(null);
  const [done, setDone] = useState<Busy>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leave = useSignOut(() => setLeaving(true));

  async function purchase() {
    if (!option) return;
    setMessage(null);
    setBusy("buy");
    try {
      await buy(option);
    } catch (error) {
      setBusy(null);
      if (!(error instanceof PurchaseCancelled)) {
        setMessage(purchaseErrorMessage(error));
      }
      return;
    }
    await confirmAccess("buy");
  }

  async function restorePurchase() {
    setMessage(null);
    setBusy("restore");
    try {
      await restore();
    } catch (error) {
      setBusy(null);
      setMessage(purchaseErrorMessage(error));
      return;
    }
    await confirmAccess("restore");
  }

  /** The store says yes; access counts once the hub agrees. */
  async function confirmAccess(kind: "buy" | "restore") {
    try {
      if (!(await hubConfirms())) {
        setBusy(null);
        setMessage(
          kind === "restore"
            ? `There's no MoniMata subscription on this ${STORE_NAME} account.`
            : "Your purchase went through, but we couldn't confirm it yet. Tap Restore purchase in a moment.",
        );
        return;
      }
    } catch (error) {
      setBusy(null);
      setMessage(errorMessage(error));
      return;
    }
    setDone(kind);
    await confirmSuccess();
    if (onClose) {
      onClose();
      return;
    }
    // The app if they have a plan; otherwise it's created (then Ready), or
    // the questionnaire makes it.
    await continueWithAccess();
  }

  // What they came for, or why they're held here.
  const opening = plans.find((plan) => plan.id === opens);
  const title = lost
    ? `${lost.owner_name}'s subscription has ended`
    : opening
      ? `Open “${opening.name}” again`
      : onClose
        ? "A plan of your own"
        : trialDays
          ? "How your free trial works"
          : unpaid
            ? "Your payment didn't go through"
            : lapsed
              ? "Your subscription has ended"
              : "Subscribe to MoniMata";

  const steps: TimelineStep[] = lost
    ? [
        {
          icon: BellIcon,
          title: `“${lost.name}” is locked`,
          body: `It opens again when ${lost.owner_name} renews. They can also hand it over to you, if you subscribe.`,
        },
        {
          icon: StarIcon,
          title: own
            ? `Or open “${own.name}” again`
            : "Or have a plan of your own",
          body: trialDays
            ? `Free for ${trialDays} days, with a reminder 2 days before that ends.`
            : own
              ? "It's as you left it, and waits for a subscription of your own."
              : BENEFITS,
        },
      ]
    : trialDays
      ? [
          { icon: UnlockIcon, title: "Today", body: BENEFITS },
          {
            icon: BellIcon,
            title: `Day ${trialDays - 2}`,
            body: "Get a reminder 2 days before your free trial ends.",
          },
          {
            icon: StarIcon,
            title: `Day ${trialDays}`,
            body: "You’ll be charged this day. Cancel at least 24 hours before.",
          },
        ]
      : [
          { icon: UnlockIcon, title: "Everything in MoniMata", body: BENEFITS },
          // In the app, only with a plan to come back to.
          (onClose ? own : lapsed)
            ? {
                icon: StarIcon,
                title:
                  onClose && !opening && own
                    ? `“${own.name}” opens again too`
                    : "Your plan is waiting",
                body: "Everything you set up is just as you left it. A bank statement can add what's come in since.",
              }
            : {
                icon: StarIcon,
                title: "Cancel any time",
                body: `In your ${STORE_NAME} settings, at least 24 hours before it renews.`,
              },
        ];

  const working = busy !== null || done !== null;

  return (
    <View style={StyleSheet.absoluteFill}>
      {known ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          // Starts under the status bar, so what scrolls up (at large text
          // sizes) goes out of sight instead of under the clock.
          style={{ marginTop: insets.top }}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: TITLE_TOP,
              paddingBottom: Math.max(insets.bottom, space[4]) + space[2],
            },
          ]}
        >
          <View style={styles.top}>
            <Rise index={0}>
              <PageHeading
                variant="headlineMediumEmphasized"
                style={styles.title}
              >
                {title}
              </PageHeading>
            </Rise>
            <SignedInAs index={1} centred />
            <Timeline steps={steps} />
          </View>

          <View style={styles.bottom}>
            <Rise index={3}>
              <Price
                option={option}
                trialDays={trialDays}
                loading={available && options.isPending}
                failed={!available || options.isError}
                onRetry={() => void options.refetch()}
              />
            </Rise>
            <Rise index={4} style={styles.actions}>
              <Button
                label={
                  trialDays ? `Start ${trialDays}-day free trial` : "Subscribe"
                }
                disabled={!option || (working && busy !== "buy")}
                loading={busy === "buy"}
                done={done === "buy"}
                onPress={() => void purchase()}
              />
              <FormMessage message={message} />
              {unpaid ? (
                <LinkButton
                  label={`Fix your payment in ${unpaid.name}`}
                  strong
                  disabled={working}
                  onPress={() => openStore(unpaid)}
                />
              ) : null}
              <LinkButton
                label="View all plans"
                disabled={!options.data?.length || working}
                onPress={() => setPlansOpen(true)}
              />
            </Rise>
            <Rise index={5} style={styles.legal}>
              <Text
                variant="bodyMedium"
                tone="secondary"
                style={styles.centred}
              >
                {trialDays
                  ? `Cancel your subscription up to 24 hours before the trial ends. You are only charged after ${trialDays} days.`
                  : `Renews automatically unless cancelled at least 24 hours before the end of the period. Cancel any time in your ${STORE_NAME} settings.`}
              </Text>
              {/* The App Store wants the terms and privacy policy wherever a
                  subscription is sold. */}
              <View style={styles.links}>
                <LinkButton
                  label={busy === "restore" ? "Restoring…" : "Restore purchase"}
                  strong
                  disabled={working || !available}
                  onPress={() => void restorePurchase()}
                />
                <LinkButton
                  label="Terms"
                  role="link"
                  onPress={() =>
                    void WebBrowser.openBrowserAsync(legalUrls.terms)
                  }
                />
                <LinkButton
                  label="Privacy Policy"
                  role="link"
                  onPress={() =>
                    void WebBrowser.openBrowserAsync(legalUrls.privacy)
                  }
                />
              </View>
              {handing ? (
                <LinkButton
                  label={`Hand “${handing.name}” over to someone in it`}
                  disabled={working}
                  onPress={() =>
                    router.push({
                      pathname: "/together",
                      params: { plan: handing.id },
                    })
                  }
                />
              ) : null}
              {/* Nobody has to pay to take their data out, or to leave. */}
              {onClose ? null : (
                <LinkButton
                  label={
                    lapsed || lost
                      ? "Export your data or delete your account"
                      : "Delete account"
                  }
                  disabled={working}
                  onPress={() => router.push("/delete-account")}
                />
              )}
            </Rise>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.waiting}>
          <ActivityIndicator accessibilityLabel="Loading your offer" />
        </View>
      )}

      <PlansSheet
        isPresented={plansOpen}
        onDismiss={() => setPlansOpen(false)}
      />

      <SignOutSheet isPresented={leaving} onDismiss={() => setLeaving(false)} />

      {(onClose || !onboarding) && (
        <Pressable
          accessibilityRole="button"
          onPress={onClose ?? leave}
          disabled={working}
          hitSlop={space[2]}
          style={({ pressed }) => [
            styles.signOut,
            {
              top: insets.top + CLOSE_TOP,
              backgroundColor: colors.background.subtle,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <Text variant="labelLarge">{onClose ? "Close" : "Sign out"}</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Asks the hub until it has heard of the purchase. Access alone isn't it: that
 * can be someone else's subscription.
 */
async function hubConfirms(): Promise<boolean> {
  for (let attempt = 1; attempt <= CONFIRM_TRIES; attempt += 1) {
    await recheckAccess();
    if (hasOwnAccess()) return true;
    if (attempt < CONFIRM_TRIES) {
      await new Promise((resolve) => setTimeout(resolve, CONFIRM_GAP_MS));
    }
  }
  return false;
}

type TimelineStep = {
  icon: (props: { color: string }) => ReactNode;
  title: string;
  body: string;
};

/**
 * Figma's track: from 10 pt above the first step to 48 pt into the last;
 * its lime tail from 8 pt into the last step, fading over 120 pt.
 */
const TRACK_LEAD = 10;
const TRACK_INTO_LAST = 48;
const TAIL_INTO_LAST = 8;
const TAIL_HEIGHT = 120;

/** The rail fills top to bottom from here (ms into the page), over this long. */
const RAIL_START = 150;
const RAIL_MS = 700;

/**
 * The trial's milestones on a rail that fills from the top as each one pops
 * in, its lime tail fading in once it's full.
 */
function Timeline({ steps }: { steps: TimelineStep[] }) {
  const { colors } = useTheme();
  const t = colors.onboarding.paywall;
  const page = usePageMotion();
  const [lastTop, setLastTop] = useState<number | null>(null);
  const fill = useSharedValue(page.reduced ? 1 : 0);

  useEffect(() => {
    if (page.reduced) return;
    fill.set(
      withDelay(
        page.baseDelay + RAIL_START,
        withTiming(1, {
          duration: RAIL_MS,
          easing: Easing.bezier(...motion.easing.out),
        }),
      ),
    );
  }, [fill, page.baseDelay, page.reduced]);

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: fill.get() }],
  }));
  const tailStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, (fill.get() - 0.8) * 5),
  }));
  /** When milestone `i` pops: as the fill reaches it. */
  const at = (i: number) =>
    RAIL_START + (i / Math.max(1, steps.length - 1)) * RAIL_MS * 0.8;

  return (
    <SlideMotionProvider
      value={{ play: true, active: true, delay: page.baseDelay }}
    >
      <View style={styles.timeline}>
        {lastTop !== null && (
          <>
            <Animated.View
              style={[
                styles.tail,
                {
                  top: lastTop + TAIL_INTO_LAST,
                  experimental_backgroundImage: `linear-gradient(180deg, ${t.tail[0]}, ${t.tail[1]})`,
                },
                tailStyle,
              ]}
            />
            <Animated.View
              style={[
                styles.track,
                {
                  top: 0,
                  height: lastTop + TRACK_INTO_LAST,
                  backgroundColor: t.track,
                  borderColor: t.trackBorder,
                },
                trackStyle,
              ]}
            />
          </>
        )}
        {steps.map((step, i) => (
          <View
            key={step.title}
            style={styles.step}
            onLayout={
              i === steps.length - 1
                ? (event: LayoutChangeEvent) =>
                    setLastTop(event.nativeEvent.layout.y)
                : undefined
            }
          >
            <View style={styles.icon}>
              <Enter at={at(i)} from={{ scale: 0.3 }} spring={springs.pop}>
                <step.icon color={t.icon} />
              </Enter>
            </View>
            <View style={styles.stepText}>
              <Enter at={at(i) + 60} from={{ x: 16 }}>
                <Text variant="titleMedium" style={styles.stepTitle}>
                  {step.title}
                </Text>
                <Text variant="bodyMedium" tone="secondary">
                  {step.body}
                </Text>
              </Enter>
            </View>
          </View>
        ))}
      </View>
    </SlideMotionProvider>
  );
}

function Price({
  option,
  trialDays,
  loading,
  failed,
  onRetry,
}: {
  option: PlanOption | undefined;
  trialDays: number | null;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <View style={styles.price}>
        <ActivityIndicator accessibilityLabel="Loading prices" />
      </View>
    );
  }
  if (failed || !option) {
    return (
      <View style={styles.price}>
        <Text variant="bodyMedium" tone="secondary" style={styles.centred}>
          {purchasesAvailable()
            ? "Couldn't load the plans."
            : "Subscriptions aren't available in this version of MoniMata."}
        </Text>
        {purchasesAvailable() ? (
          <LinkButton label="Try again" strong onPress={onRetry} />
        ) : null}
      </View>
    );
  }
  const yearly = option.billing === "yearly";
  return (
    <View style={styles.price}>
      {trialDays ? (
        <Text variant="bodyLarge" tone="secondary" style={styles.centred}>
          {`${trialDays}-day free trial, then`}
        </Text>
      ) : null}
      <Text variant="bodyLarge" tone="secondary" style={styles.centred}>
        <Text variant="titleMedium" tone="primary">
          {`${option.price} per ${yearly ? "year" : "month"}`}
        </Text>
        {yearly && option.perMonth ? ` (${option.perMonth} / month)` : ""}
      </Text>
    </View>
  );
}

function LinkButton({
  label,
  onPress,
  disabled,
  strong = false,
  role = "button",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  strong?: boolean;
  /** "link" for a page on the website. */
  role?: "button" | "link";
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={space[2]}
      style={styles.link}
    >
      {({ pressed }) => (
        <Text
          variant={strong ? "labelLarge" : "bodyMedium"}
          tone={strong ? "primary" : "secondary"}
          style={{ opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: layout.screenPadding,
    gap: space[8],
  },
  top: { gap: space[6] },
  title: { textAlign: "center", paddingHorizontal: space[4] },
  centred: { textAlign: "center" },
  timeline: { gap: space[6], paddingTop: TRACK_LEAD },
  track: {
    position: "absolute",
    transformOrigin: "top",
    left: 0,
    width: 34,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  tail: {
    position: "absolute",
    left: 0,
    width: 34,
    height: TAIL_HEIGHT,
    borderRadius: radius.full,
  },
  step: { flexDirection: "row", gap: 22 },
  icon: { width: 34, alignItems: "center", paddingTop: 2 },
  stepText: { flex: 1 },
  stepTitle: { marginBottom: space[1.5] },
  bottom: { gap: space[3] },
  price: { alignItems: "center", gap: space[1], minHeight: 46 },
  actions: { gap: space[2] },
  legal: { gap: space[3], paddingHorizontal: space[1] },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: space[6],
  },
  link: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  signOut: {
    position: "absolute",
    right: layout.screenPadding,
    minHeight: 32,
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
