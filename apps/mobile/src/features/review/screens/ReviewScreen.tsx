// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  Review,
  ReviewCard,
  ReviewGroup,
  Streak,
} from "@monimata/shared-types";
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { ClockRewind } from "@untitledui/icons/ClockRewind";
import { Inbox01 } from "@untitledui/icons/Inbox01";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StreakCelebration, StreakFinish, useStreak } from "@/features/streak";
import { usePlanAccounts } from "@/features/transactions/api/transactions";
import { TransactionSnackbar } from "@/features/transactions/components/AddTransactionButton";
import { CategoryPicker } from "@/features/transactions/components/CategoryPicker";
import { useTransactionNotice } from "@/features/transactions/notice";
import { useReadOut } from "@/lib/a11y/useReadOut";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  Button,
  EmptyState,
  Icon,
  LIST_GAP,
  ListItem,
  Text,
  headerActions,
  impactFeedback,
  layout,
  motion,
  positionOf,
  radius,
  space,
  stackHeader,
  successFeedback,
  useTheme,
  SNACKBAR_ROOM,
} from "@/ui";

import { useAnswers } from "../answers";
import {
  cardKey,
  groupKey,
  useReview,
  type Answer,
  type Pile,
} from "../api/review";
import { CardContent } from "../components/CardContent";
import { Deck, type Side } from "../components/Deck";
import { GroupRow } from "../components/GroupRow";
import { GroupSheet } from "../components/GroupSheet";
import { SortHistoryPrompt } from "../components/SortHistoryPrompt";
import { questionOf, type Choice } from "../questions";
import { swipeLearned, swipeShown, useSwipeHint } from "../swipeHint";

/** What the category picker is open for. */
type Choosing = {
  ids: string[];
  /** The Prediction, ticked in the list. */
  now: string | null;
  /** Money in can also be Income. */
  income: boolean;
  onPick: (answer: Answer) => void;
};

const WORDS = {
  review: {
    title: "Review",
    failed: "Review didn't load",
    loading: "Loading what there is to review",
    groups: "More than one from the same place",
    how: "Settle each together, or tap one to see what's in it.",
    done: "All caught up",
    after: "Your plan shows where everything went.",
  },
  history: {
    title: "Sort your history",
    failed: "Your history didn't load",
    loading: "Loading your history",
    groups: "What was it for?",
    how: "Money you spent before you started here. Sorting it fills in your reports and leaves your plan as it is.",
    done: "All sorted",
    after: "Your reports show where everything went.",
  },
} as const satisfies Record<Pile, Record<string, string>>;

/**
 * Review: transactions MoniMata predicted or has a question about. Merchants
 * with several come first, to settle together; the rest are a deck of cards.
 */
export function ReviewScreen() {
  return <Questions pile="review" />;
}

/**
 * The same for history that has no Category, so reports can say where the
 * money went: every Merchant in one list, the one most was spent with first.
 * It's no part of keeping up with Review, so it does nothing for the Streak.
 */
export function SortHistoryScreen() {
  return <Questions pile="history" />;
}

function Questions({ pile }: { pile: Pile }) {
  const { colors } = useTheme();
  const words = WORDS[pile];
  const review = useReview(pile);
  // Opened from a transaction or its push, its card comes before everything
  // else. Another push while it's open starts it afresh, on that one.
  const { first } = useLocalSearchParams<{ first?: string }>();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, words.title),
          // iOS 26 goes back on a swipe right from anywhere, which here is a
          // yes. Swiping from the edge still goes back.
          fullScreenGestureEnabled: false,
        }}
      />
      {review.data ? (
        <Waiting key={first} pile={pile} review={review.data} first={first} />
      ) : (
        <>
          {review.isError || review.fetchStatus === "paused" ? (
            <EmptyState
              title={words.failed}
              body={
                review.isError
                  ? errorMessage(review.error)
                  : "It'll load once you're back online."
              }
              action={
                review.isError
                  ? { label: "Try again", onPress: () => void review.refetch() }
                  : undefined
              }
              framed={false}
              style={styles.alone}
            />
          ) : (
            <ActivityIndicator
              accessibilityLabel={words.loading}
              color={colors.text.secondary}
              style={styles.alone}
            />
          )}
        </>
      )}
    </View>
  );
}

function Waiting({
  pile,
  review,
  first,
}: {
  pile: Pile;
  review: Review;
  first?: string;
}) {
  const words = WORDS[pile];
  const router = useRouter();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const accounts = usePlanAccounts().data ?? [];
  const currency = usePlanCurrency();
  const {
    undo,
    answer,
    putOff,
    lookAgain,
    groups,
    cards,
    later,
    returned,
    sending,
    answered,
    earned,
  } = useAnswers(review, pile);
  const saying = useTransactionNotice((state) => state.notice !== null);
  const known = useStreak().data;
  const hint = useSwipeHint();
  const [passedGroups, setPassedGroups] = useState(first !== undefined);
  // A card on its way out, for a button; a null answer is for later.
  const [leaving, setLeaving] = useState<{
    key: string;
    side: Side;
    answer: Answer | null;
  } | null>(null);
  const [footer, setFooter] = useState(0);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<ReviewGroup | null>(null);
  const [showing, setShowing] = useState(false);
  const [openings, setOpenings] = useState(0);

  // What was just undone comes before all, then the one Review was opened for.
  const turn = (card: ReviewCard) => {
    const undone = returned.findIndex(({ key }) => key === cardKey(card));
    if (undone >= 0) return undone;
    return returned.length + (card.transaction.id === first ? 0 : 1);
  };
  const deck = cards
    .filter((card) => !later.includes(cardKey(card)))
    .sort((a, b) => turn(a) - turn(b));
  const [top] = deck;
  const question = top ? questionOf(top, accounts) : null;
  const inGroups = groups.length > 0 && !passedGroups;
  const predicted = groups.filter((g) => g.category);
  const ready = predicted.flatMap((g) => g.transactions.map((t) => t.id));

  // Each card is read out as it comes up, before anything can be answered.
  const topCard = useReadOut(top && !inGroups ? cardKey(top) : null);

  // Not while an answer is on its way: it may come back.
  const finished = cards.length + groups.length === 0 && !sending;

  const choose = (next: Choosing) => {
    setOpenings((n) => n + 1);
    setChoosing(next);
    setPicking(true);
  };
  const answerGroup = (group: ReviewGroup, next: Answer) =>
    answer(next, { keys: [groupKey(group)], name: group.name });
  const chooseForGroup = (group: ReviewGroup, ids: string[]) =>
    choose({
      ids,
      now: group.category?.id ?? null,
      income: false,
      onPick: (next) => answerGroup(group, next),
    });

  // An answer given with a button or a chip sends the card off first.
  const sendOff = (next: Answer | null, side: Side = "right") =>
    top &&
    setLeaving((now) => now ?? { key: cardKey(top), side, answer: next });
  const gone = (key: string, side: Side) => {
    const card = cards.find((c) => cardKey(c) === key);
    const pressed = leaving?.key === key;
    if (pressed) setLeaving(null);
    else swipeLearned();
    if (!card) return;
    const yes = side === "right" ? questionOf(card, accounts).yes : null;
    const next = pressed ? leaving.answer : yes?.answer;
    if (!next) return putOff(key);
    const { display_name, narration } = card.transaction;
    answer(next, { keys: [key], side, name: display_name || narration });
  };

  const footerStyle = [styles.footer, { paddingBottom: bottom + space[4] }];

  let body;
  if (inGroups) {
    body = (
      <>
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.list}
          testID="review-groups"
        >
          {review.held > 0 ? (
            <Held
              count={review.held}
              onPress={() => router.push("/bank-alerts")}
            />
          ) : null}
          <View style={styles.heading}>
            <Text variant="titleMedium" accessibilityRole="header">
              {words.groups}
            </Text>
            <Text variant="bodyMedium" tone="secondary">
              {words.how}
            </Text>
          </View>
          <View style={styles.rows}>
            {groups.map((group, i) => (
              <Animated.View
                key={groupKey(group)}
                entering={
                  returned.some(({ key }) => key === groupKey(group))
                    ? FadeIn.duration(motion.duration.base)
                    : undefined
                }
                exiting={FadeOut.duration(motion.duration.fast)}
                layout={CLOSE_UP}
              >
                <GroupRow
                  group={group}
                  position={positionOf(i, groups.length)}
                  currency={currency}
                  onOpen={() => {
                    setOpenings((n) => n + 1);
                    setOpen(group);
                    setShowing(true);
                  }}
                  onAnswer={(choice: Choice) =>
                    answerGroup(group, choice.answer)
                  }
                  onChoose={() =>
                    chooseForGroup(
                      group,
                      group.transactions.map((t) => t.id),
                    )
                  }
                />
              </Animated.View>
            ))}
          </View>
        </ScrollView>
        <View
          style={footerStyle}
          onLayout={(e) => setFooter(e.nativeEvent.layout.height)}
        >
          {predicted.length > 1 ? (
            <Button
              label={`Confirm all ${ready.length}`}
              onPress={() =>
                answer(
                  { kind: "confirm", ids: ready },
                  { keys: predicted.map(groupKey) },
                )
              }
              testID="review-confirm-all"
            />
          ) : null}
          {deck.length > 0 ? (
            <Button
              label={
                deck.length === 1
                  ? "Go to the other one"
                  : `Go to the other ${deck.length}`
              }
              variant="secondary"
              onPress={() => setPassedGroups(true)}
              testID="review-to-cards"
            />
          ) : null}
        </View>
      </>
    );
  } else if (top && question) {
    body = (
      <>
        <View style={styles.cards}>
          <View style={styles.above}>
            <Text
              variant="bodyMedium"
              tone="secondary"
              accessibilityLiveRegion="polite"
              testID="review-left"
            >
              {deck.length === 1 ? "Last one" : `${deck.length} to go`}
            </Text>
            {hint.swiped ? null : (
              // Not for screen readers, where a swipe moves between controls:
              // they have the buttons.
              <Animated.View
                exiting={FadeOut.duration(motion.duration.fast)}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
              >
                <Text variant="bodyMedium" tone="secondary">
                  {question.yes
                    ? "Swipe right for yes, left for later"
                    : "Swipe left for later"}
                </Text>
              </Animated.View>
            )}
          </View>
          <View style={[styles.deck, { maxHeight: CARD_HEIGHT * fontScale }]}>
            <Deck
              cards={deck.slice(0, 3).map((card, i) => ({
                key: cardKey(card),
                content: (
                  <CardContent
                    card={card}
                    first={i === 0 ? topCard : undefined}
                    question={questionOf(card, accounts)}
                    accounts={accounts}
                    currency={currency}
                    onAnswer={sendOff}
                    onChoose={() =>
                      choose({
                        ids: [card.transaction.id],
                        now: card.category?.id ?? null,
                        income: card.transaction.type === "credit",
                        onPick: sendOff,
                      })
                    }
                    onOpen={() =>
                      router.push({
                        pathname: "/transaction/[id]",
                        params: { id: card.transaction.id },
                      })
                    }
                  />
                ),
              }))}
              right={question.yes?.label ?? null}
              left="Later"
              leaving={leaving}
              onGone={gone}
              returning={
                returned.find(({ key }) => key === cardKey(top))?.side ?? null
              }
              // On a card that shows both ways.
              teach={question.yes !== null && !hint.shown && !hint.swiped}
              onTaught={swipeShown}
            />
          </View>
        </View>
        <View
          style={footerStyle}
          onLayout={(e) => setFooter(e.nativeEvent.layout.height)}
        >
          {question.yes ? (
            <Button
              label={question.yes.label}
              onPress={() => question.yes && sendOff(question.yes.answer)}
              testID="review-yes"
            />
          ) : question.canChoose ? (
            <Button
              label="Choose a category"
              onPress={() =>
                choose({
                  ids: [top.transaction.id],
                  now: null,
                  income: top.transaction.type === "credit",
                  onPick: sendOff,
                })
              }
              testID="review-choose-first"
            />
          ) : null}
          <View style={styles.beside}>
            <Button
              label="Later"
              variant="secondary"
              onPress={() => sendOff(null, "left")}
              style={styles.fill}
              testID="review-later"
            />
            {question.no ? (
              <Button
                label={question.no.label}
                variant="secondary"
                onPress={() =>
                  question.no && sendOff(question.no.answer, "left")
                }
                style={styles.fill}
                testID="review-no"
              />
            ) : null}
          </View>
        </View>
      </>
    );
  } else if (sending) {
    body = (
      <Animated.View
        entering={FadeIn.delay(motion.duration.slow)}
        style={styles.sending}
      >
        <ActivityIndicator
          accessibilityLabel="Sending your answer"
          color={colors.text.secondary}
        />
      </Animated.View>
    );
  } else {
    body = (
      <Finished
        words={words}
        celebrate={answered && finished}
        arrived={answered || later.length > 0}
        streak={pile === "review" ? (earned ?? known ?? null) : null}
        earned={earned !== null}
        waiting={
          cards.length +
          groups.reduce((sum, g) => sum + g.transactions.length, 0)
        }
        held={review.held}
        offersHistory={pile === "review"}
        onAgain={() => {
          lookAgain();
          setPassedGroups(false);
        }}
        onHeld={() => router.push("/bank-alerts")}
        onDone={() => router.back()}
        onFooter={setFooter}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={headerActions(
          colors,
          undo
            ? [
                {
                  icon: "undo",
                  accessibilityLabel: "Undo",
                  onPress: () => {
                    const undone = undo();
                    if (!undone) return;
                    impactFeedback();
                    setPassedGroups(undone === "cards");
                  },
                  testID: "review-undo",
                },
              ]
            : [],
        )}
      />
      {body}
      <GroupSheet
        key={`group-${openings}`}
        group={open}
        isPresented={showing}
        onDismiss={() => setShowing(false)}
        accounts={accounts}
        currency={currency}
        onAnswer={(choice) => open && answerGroup(open, choice.answer)}
        onChoose={(ids) => {
          setShowing(false);
          if (open) chooseForGroup(open, ids);
        }}
      />
      <CategoryPicker
        key={`choose-${openings}`}
        isPresented={picking}
        onDismiss={() => setPicking(false)}
        currency={currency}
        selected={choosing?.now ?? null}
        none={choosing?.income ? "income" : undefined}
        onPick={(categoryId) =>
          choosing?.onPick({
            kind: "categorise",
            ids: choosing.ids,
            categoryId,
          })
        }
      />
      <TransactionSnackbar above={footer} />
      <StreakCelebration
        earned={earned}
        finished={finished}
        above={saying ? footer + SNACKBAR_ROOM : footer}
      />
    </>
  );
}

/** Bank alerts that wait for an account aren't transactions yet. */
function Held({ count, onPress }: { count: number; onPress: () => void }) {
  const title =
    count === 1
      ? "Alerts for an account to sort out"
      : `Alerts for ${count} accounts to sort out`;
  const line = "They come in once you say which account they're for.";
  return (
    <ListItem
      icon={Inbox01}
      position="only"
      title={title}
      titleLines={2}
      supporting={line}
      supportingLines={2}
      accessibilityLabel={`${title}. ${line}`}
      onPress={onPress}
      testID="review-held"
    />
  );
}

/** Nothing left, or only what the user put off. */
function Finished({
  words,
  celebrate,
  arrived,
  streak,
  earned,
  waiting,
  held,
  offersHistory,
  onAgain,
  onHeld,
  onDone,
  onFooter,
}: {
  words: (typeof WORDS)[Pile];
  celebrate: boolean;
  /** From a last card, and not on opening an empty Review. */
  arrived: boolean;
  streak: Streak | null;
  /** An answer in this visit made today count. */
  earned: boolean;
  waiting: number;
  held: number;
  /** With Review done, what was spent before the plan is next. */
  offersHistory: boolean;
  onAgain: () => void;
  onHeld: () => void;
  onDone: () => void;
  /** How tall its buttons are, for the snackbar over them. */
  onFooter: (height: number) => void;
}) {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const heading = useReadOut("finished", { onArrival: arrived });
  useEffect(() => {
    if (celebrate) successFeedback();
  }, [celebrate]);
  return (
    <>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.finished}
        testID="review-finished"
      >
        {celebrate && streak?.reviewed_today ? (
          <StreakFinish streak={streak} earned={earned} first={heading} />
        ) : (
          <>
            <Animated.View
              entering={celebrate ? ZoomIn.springify().damping(14) : undefined}
              style={[
                styles.mark,
                {
                  backgroundColor: waiting
                    ? colors.background.subtle
                    : colors.background.brandTint,
                },
              ]}
            >
              <Icon
                icon={waiting ? ClockRewind : CheckCircle}
                size="xl"
                tone={waiting ? "secondary" : "brand"}
              />
            </Animated.View>
            <Animated.View
              entering={FadeIn.duration(motion.duration.slow)}
              style={styles.words}
            >
              <Text
                ref={heading}
                variant="headlineSmall"
                accessibilityRole="header"
                style={styles.center}
              >
                {waiting ? `${waiting} for later` : words.done}
              </Text>
              <Text tone="secondary" style={styles.center}>
                {waiting
                  ? "They stay here until you've looked at them."
                  : words.after}
              </Text>
            </Animated.View>
          </>
        )}
        {held > 0 ? (
          <View style={styles.held}>
            <Held count={held} onPress={onHeld} />
          </View>
        ) : null}
        {offersHistory && !waiting ? <SortHistoryPrompt /> : null}
      </ScrollView>
      <View
        style={[styles.footer, { paddingBottom: bottom + space[4] }]}
        onLayout={(e) => onFooter(e.nativeEvent.layout.height)}
      >
        <Button label="Done" onPress={onDone} testID="review-done" />
        {waiting ? (
          <Button
            label="Look at them now"
            variant="secondary"
            onPress={onAgain}
            testID="review-again"
          />
        ) : null}
      </View>
    </>
  );
}

/** As tall as a card gets, for text at its usual size. */
const CARD_HEIGHT = 480;
const CLOSE_UP = LinearTransition.duration(motion.duration.base);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  alone: { marginTop: space[12], marginHorizontal: layout.screenPadding },
  sending: { flex: 1, justifyContent: "center" },
  list: {
    padding: layout.screenPadding,
    gap: layout.sectionGap,
  },
  heading: { gap: space[1] },
  rows: { gap: LIST_GAP },
  footer: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[4],
    gap: space[2],
  },
  beside: { flexDirection: "row", gap: space[2] },
  cards: {
    flex: 1,
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    gap: space[2],
  },
  above: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: space[4],
  },
  // The cards underneath show below the top one.
  deck: { flex: 1, marginBottom: space[5] },
  finished: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: layout.screenPadding,
    gap: space[6],
  },
  mark: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  words: { gap: space[2], alignItems: "center" },
  center: { textAlign: "center" },
  held: { alignSelf: "stretch" },
});
