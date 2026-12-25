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

import { StreakFinish, StreakInReview, useStreak } from "@/features/streak";
import { usePlanAccounts } from "@/features/transactions/api/transactions";
import { TransactionSnackbar } from "@/features/transactions/components/AddTransactionButton";
import { CategoryPicker } from "@/features/transactions/components/CategoryPicker";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  Button,
  EmptyState,
  Icon,
  LIST_GAP,
  ListItem,
  Text,
  layout,
  motion,
  positionOf,
  radius,
  space,
  stackHeader,
  successFeedback,
  useTheme,
} from "@/ui";

import {
  cardKey,
  groupKey,
  useAnswer,
  useReview,
  type Answer,
} from "../api/review";
import { CardContent } from "../components/CardContent";
import { Deck, type Side } from "../components/Deck";
import { GroupRow } from "../components/GroupRow";
import { GroupSheet } from "../components/GroupSheet";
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

/**
 * Review: transactions MoniMata predicted or has a question about. Merchants
 * with several come first, to settle together; the rest are a deck of cards.
 */
export function ReviewScreen() {
  const { colors } = useTheme();
  const review = useReview();
  // Opened from a transaction or its push, its card comes before everything
  // else. Another push while it's open starts it afresh, on that one.
  const { first } = useLocalSearchParams<{ first?: string }>();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, "Review"),
          // iOS 26 goes back on a swipe right from anywhere, which here is a
          // yes. Swiping from the edge still goes back.
          fullScreenGestureEnabled: false,
        }}
      />
      {review.data ? (
        <Waiting key={first} review={review.data} first={first} />
      ) : (
        <>
          {review.isError || review.fetchStatus === "paused" ? (
            <EmptyState
              title="Review didn't load"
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
              accessibilityLabel="Loading what there is to review"
              color={colors.text.secondary}
              style={styles.alone}
            />
          )}
        </>
      )}
    </View>
  );
}

function Waiting({ review, first }: { review: Review; first?: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const accounts = usePlanAccounts().data ?? [];
  const currency = usePlanCurrency();
  const { answer, answering, answered, earned } = useAnswer();
  const known = useStreak().data;
  const hint = useSwipeHint();
  // For later: they stay in Review, and are passed over until next time.
  const [later, setLater] = useState<readonly string[]>([]);
  const [passedGroups, setPassedGroups] = useState(first !== undefined);
  // The top card on its way out, for a button; a null answer is for later.
  const [leaving, setLeaving] = useState<{
    side: Side;
    answer: Answer | null;
  } | null>(null);
  const [footer, setFooter] = useState(0);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<ReviewGroup | null>(null);
  const [showing, setShowing] = useState(false);
  const [openings, setOpenings] = useState(0);

  const groups = review.groups.filter((g) => !answering.includes(groupKey(g)));
  const cards = review.cards.filter((c) => !answering.includes(cardKey(c)));
  const isFirst = (card: ReviewCard) => card.transaction.id === first;
  const deck = [
    ...cards.filter(isFirst),
    ...cards.filter((c) => !isFirst(c)),
  ].filter((c) => !later.includes(cardKey(c)));
  const [top] = deck;
  const question = top ? questionOf(top, accounts) : null;
  const inGroups = groups.length > 0 && !passedGroups;
  const predicted = groups.filter((g) => g.category);
  const ready = predicted.flatMap((g) => g.transactions.map((t) => t.id));

  // Not while an answer is on its way: it may come back.
  const finished = cards.length + groups.length === 0 && answering.length === 0;

  const choose = (next: Choosing) => {
    setOpenings((n) => n + 1);
    setChoosing(next);
    setPicking(true);
  };
  const answerGroup = (group: ReviewGroup, next: Answer) =>
    void answer(next, { keys: [groupKey(group)], name: group.name });
  const answerCard = (card: ReviewCard, next: Answer) =>
    void answer(next, {
      keys: [cardKey(card)],
      name: card.transaction.display_name || card.transaction.narration,
    });
  const chooseForGroup = (group: ReviewGroup, ids: string[]) =>
    choose({
      ids,
      now: group.category?.id ?? null,
      income: false,
      onPick: (next) => answerGroup(group, next),
    });

  // An answer given with a button or a chip sends the card off first.
  const sendOff = (next: Answer | null, side: Side = "right") =>
    setLeaving((now) => now ?? { side, answer: next });
  const gone = (side: Side) => {
    const swiped = side === "right" ? question?.yes?.answer : null;
    const next = leaving ? leaving.answer : swiped;
    if (!leaving) swipeLearned();
    setLeaving(null);
    if (!top) return;
    if (next) answerCard(top, next);
    else setLater((now) => [...now, cardKey(top)]);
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
              More than one from the same place
            </Text>
            <Text variant="bodyMedium" tone="secondary">
              Settle each together, or tap one to see what&apos;s in it.
            </Text>
          </View>
          <View style={styles.rows}>
            {groups.map((group, i) => (
              <Animated.View
                key={groupKey(group)}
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
                void answer(
                  { kind: "confirm", ids: ready },
                  { keys: predicted.map(groupKey) },
                )
              }
              testID="review-confirm-all"
            />
          ) : null}
          {deck.length > 0 ? (
            <Button
              label={`Go to the other ${deck.length}`}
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
              cards={deck.slice(0, 3).map((card) => ({
                key: cardKey(card),
                content: (
                  <CardContent
                    card={card}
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
              leaving={leaving?.side ?? null}
              onGone={gone}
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
  } else if (answering.length > 0) {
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
        celebrate={answered && finished}
        streak={earned ?? known ?? null}
        earned={earned !== null}
        waiting={
          cards.length +
          groups.reduce((sum, g) => sum + g.transactions.length, 0)
        }
        held={review.held}
        onAgain={() => {
          setLater([]);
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
      <StreakInReview earned={earned} finished={finished} above={footer} />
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
  celebrate,
  streak,
  earned,
  waiting,
  held,
  onAgain,
  onHeld,
  onDone,
  onFooter,
}: {
  celebrate: boolean;
  streak: Streak | null;
  /** An answer in this visit made today count. */
  earned: boolean;
  waiting: number;
  held: number;
  onAgain: () => void;
  onHeld: () => void;
  onDone: () => void;
  /** How tall its buttons are, for the snackbar over them. */
  onFooter: (height: number) => void;
}) {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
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
          <StreakFinish streak={streak} earned={earned} />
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
                variant="headlineSmall"
                accessibilityRole="header"
                style={styles.center}
              >
                {waiting ? `${waiting} for later` : "All caught up"}
              </Text>
              <Text tone="secondary" style={styles.center}>
                {waiting
                  ? "They stay here until you've looked at them."
                  : "Your plan shows where everything went."}
              </Text>
            </Animated.View>
          </>
        )}
        {held > 0 ? (
          <View style={styles.held}>
            <Held count={held} onPress={onHeld} />
          </View>
        ) : null}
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
