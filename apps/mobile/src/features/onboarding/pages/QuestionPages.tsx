// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The questionnaire's questions (Figma 55:9792 to 45:7651). Each answer is
 * saved as it's picked, so leaving and coming back keeps it.
 */
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { ChipGroup, OptionRow, space, Text, TextField, useTheme } from "@/ui";

import { QuestionPage } from "../components/QuestionPage";
import { SignedInAs } from "../components/SignedInAs";
import {
  InstagramMark,
  TikTokMark,
  XMark,
  YouTubeMark,
} from "../components/SocialMarks";
import {
  debtOptions,
  funGroups,
  goalOptions,
  heardFromOptions,
  householdOptions,
  toggle,
  transportOptions,
  type HeardFrom,
  type Option,
} from "../questionnaire";
import { Rise } from "../stage/enter";
import { goTo, setAnswers, useOnboarding, type Step } from "../store";

export function FirstNamePage() {
  const name = useOnboarding((state) => state.answers.firstName);
  const next = () => {
    setAnswers({ firstName: name.trim() });
    goTo("heardFrom");
  };
  return (
    <QuestionPage
      title="What should we call you?"
      note={<SignedInAs index={0} />}
      subtitle="Just your first name is fine."
      inlineAction
      action={{ label: "Continue", onPress: next, disabled: !name.trim() }}
    >
      <Rise index={2}>
        <TextField
          label="First name"
          value={name}
          onChangeText={(firstName) => setAnswers({ firstName })}
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          returnKeyType="next"
          onSubmitEditing={() => {
            if (name.trim()) next();
          }}
          autoFocus
          maxLength={50}
        />
      </Rise>
    </QuestionPage>
  );
}

/** The social networks show their own marks. */
const marks: Partial<Record<HeardFrom, ReactNode>> = {
  instagram: <InstagramMark />,
  tiktok: <TikTokMark />,
  x: <XMark />,
  youtube: <YouTubeMark />,
};

export function HeardFromPage() {
  const heardFrom = useOnboarding((state) => state.answers.heardFrom);
  return (
    <QuestionPage
      title="How did you hear about MoniMata?"
      subtitle="Tell us where you heard about us."
      action={{
        label: "Continue",
        onPress: () => goTo("goals"),
        disabled: !heardFrom,
      }}
    >
      <View accessibilityRole="radiogroup" style={styles.options}>
        {heardFromOptions.map((option, i) => (
          <Rise key={option.value} index={2 + i}>
            <OptionRow
              role="radio"
              label={option.label}
              emoji={option.emoji}
              leading={marks[option.value]}
              selected={heardFrom === option.value}
              onPress={() => setAnswers({ heardFrom: option.value })}
            />
          </Rise>
        ))}
      </View>
    </QuestionPage>
  );
}

/** A question answered by picking any number of rows. */
function PickAll<T extends string>({
  title,
  subtitle,
  options,
  value,
  onChange,
  exclusive,
  next,
}: {
  title: string;
  subtitle: string;
  options: readonly Option<T>[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  /** Options that can't be picked with any other ("No debt"). */
  exclusive?: readonly T[];
  next: Step;
}) {
  return (
    <QuestionPage
      title={title}
      subtitle={subtitle}
      action={{
        label: "Continue",
        onPress: () => goTo(next),
        disabled: value.length === 0,
      }}
    >
      <View style={styles.options}>
        {options.map((option, i) => (
          <Rise key={option.value} index={2 + i}>
            <OptionRow
              role="checkbox"
              label={option.label}
              emoji={option.emoji}
              selected={value.includes(option.value)}
              onPress={() => onChange(toggle(value, option.value, exclusive))}
            />
          </Rise>
        ))}
      </View>
    </QuestionPage>
  );
}

export function GoalsPage() {
  const name = useOnboarding((state) => state.answers.firstName);
  const goals = useOnboarding((state) => state.answers.goals);
  return (
    <PickAll
      title={name ? `Why are you here, ${name}?` : "Why are you here?"}
      subtitle="Pick all that fit."
      options={goalOptions}
      value={goals}
      onChange={(value) => setAnswers({ goals: value })}
      next="socialProof"
    />
  );
}

export function HouseholdPage() {
  const household = useOnboarding((state) => state.answers.household);
  return (
    <PickAll
      title="Who's in your household?"
      subtitle="Pick everyone you spend money on."
      options={householdOptions}
      value={household}
      onChange={(value) => setAnswers({ household: value })}
      next="debts"
    />
  );
}

export function DebtsPage() {
  const debts = useOnboarding((state) => state.answers.debts);
  return (
    <PickAll
      title="Do you have any debt?"
      subtitle="We'll add a category for each one."
      options={debtOptions}
      value={debts}
      onChange={(value) => setAnswers({ debts: value })}
      exclusive={["none"]}
      next="transport"
    />
  );
}

export function TransportPage() {
  const transport = useOnboarding((state) => state.answers.transport);
  return (
    <PickAll
      title="How do you get around?"
      subtitle="Pick all that fit."
      options={transportOptions}
      value={transport}
      onChange={(value) => setAnswers({ transport: value })}
      next="fun"
    />
  );
}

/** Fun is optional: a plan without fun money is still a plan. */
export function FunPage() {
  const { colors } = useTheme();
  const fun = useOnboarding((state) => state.answers.fun);
  return (
    <QuestionPage
      title="Add some fun"
      subtitle="Money for the things you enjoy keeps a plan going."
      action={{ label: "Continue", onPress: () => goTo("building") }}
    >
      {funGroups.map((group, i) => (
        <Rise key={group.label} index={2 + i} style={styles.group}>
          <View style={styles.heading}>
            <Text variant="bodyMedium" tone="secondary">
              {group.label}
            </Text>
            <View
              style={[styles.rule, { backgroundColor: colors.border.default }]}
            />
          </View>
          <ChipGroup
            multiple
            appearance="tint"
            accessibilityLabel={group.label}
            options={group.options}
            value={fun}
            onChange={(value) => setAnswers({ fun: value })}
          />
        </Rise>
      ))}
    </QuestionPage>
  );
}

const styles = StyleSheet.create({
  options: { gap: space[3] },
  group: { gap: space[3], marginBottom: space[2] },
  heading: { flexDirection: "row", alignItems: "center", gap: space[2] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
});
