// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The onboarding questionnaire's questions and options (Figma 55:9792 to
 * 45:7651). Option values are the API's (`POST /plan-templates`), which turns
 * the answers into the starter plan; labels and emoji are the design's.
 */
import type {
  OnboardingCount,
  PlanTemplateAnswers,
} from "@monimata/shared-types";

export type HeardFrom = NonNullable<OnboardingCount["heard_from"]>;
export type Goal = NonNullable<PlanTemplateAnswers["goals"]>[number];
export type Household = NonNullable<PlanTemplateAnswers["household"]>[number];
export type Debt = NonNullable<PlanTemplateAnswers["debts"]>[number];
export type Transport = NonNullable<PlanTemplateAnswers["transport"]>[number];
export type Fun = NonNullable<PlanTemplateAnswers["fun"]>[number];

/** What the user has answered so far. */
export type Answers = {
  firstName: string;
  heardFrom: HeardFrom | null;
  goals: Goal[];
  household: Household[];
  debts: Debt[];
  transport: Transport[];
  fun: Fun[];
};

export const noAnswers: Answers = {
  firstName: "",
  heardFrom: null,
  goals: [],
  household: [],
  debts: [],
  transport: [],
  fun: [],
};

/** The answers that shape the plan, as the API takes them. It keeps none. */
export function answersForApi(answers: Answers): PlanTemplateAnswers {
  return {
    goals: answers.goals,
    household: answers.household,
    debts: answers.debts,
    transport: answers.transport,
    fun: answers.fun,
  };
}

export type Option<T extends string> = {
  value: T;
  label: string;
  /** Shown before the label; brand options show their mark instead. */
  emoji?: string;
};

/** Social networks show their own marks (components/SocialMarks). */
export const heardFromOptions: readonly Option<HeardFrom>[] = [
  { value: "friend_or_family", label: "A family or friend", emoji: "👫" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "x", label: "X (Twitter)" },
  { value: "youtube", label: "YouTube" },
  { value: "podcast", label: "A podcast", emoji: "🎙️" },
  { value: "other", label: "Somewhere else", emoji: "📍" },
];

export const goalOptions: readonly Option<Goal>[] = [
  {
    value: "paycheck_to_paycheck",
    label: "Stop living paycheck to paycheck",
    emoji: "💸",
  },
  { value: "pay_off_debt", label: "Pay off debt", emoji: "💳" },
  {
    value: "save_for_something_big",
    label: "Save for something big",
    emoji: "🎯",
  },
  {
    value: "less_money_stress",
    label: "Stop stressing about money",
    emoji: "😌",
  },
  { value: "guilt_free_spending", label: "Spend without guilt", emoji: "🛍️" },
];

export const householdOptions: readonly Option<Household>[] = [
  { value: "just_me", label: "Just me", emoji: "🙋" },
  { value: "partner", label: "A partner", emoji: "💞" },
  { value: "children", label: "Children", emoji: "👶" },
  {
    value: "family_support",
    label: "Parents or family I support",
    emoji: "👪",
  },
  { value: "pets", label: "Pets", emoji: "🐾" },
];

export const debtOptions: readonly Option<Debt>[] = [
  { value: "car_loan", label: "Car loan", emoji: "🚗" },
  { value: "student_loan", label: "Student loan", emoji: "🎓" },
  { value: "credit_card", label: "Credit card", emoji: "💳" },
  { value: "personal_loan", label: "Personal or app loan", emoji: "📱" },
  {
    value: "owed_to_family",
    label: "Money owed to family or friends",
    emoji: "🤝",
  },
  { value: "none", label: "No debt", emoji: "✅" },
];

export const transportOptions: readonly Option<Transport>[] = [
  { value: "own_car", label: "My own car", emoji: "🚗" },
  { value: "ride_hailing", label: "Bolt or Uber", emoji: "🚕" },
  { value: "bus", label: "Danfo or BRT bus", emoji: "🚌" },
  { value: "keke_or_okada", label: "Keke or okada", emoji: "🛺" },
  { value: "train", label: "Train", emoji: "🚆" },
  { value: "walk", label: "Mostly walk", emoji: "🚶" },
];

export const funGroups: readonly {
  label: string;
  options: readonly Option<Fun>[];
}[] = [
  {
    label: "Going out & social",
    options: [
      { value: "eating_out", label: "Eating out", emoji: "🍲" },
      { value: "owambe", label: "Owambe & events", emoji: "🎊" },
      { value: "travel", label: "Travel", emoji: "✈️" },
      { value: "gifts", label: "Gifts", emoji: "🎁" },
    ],
  },
  {
    label: "At home",
    options: [
      { value: "streaming", label: "Streaming", emoji: "📺" },
      { value: "gaming", label: "Gaming", emoji: "🎮" },
      { value: "hobbies", label: "Hobbies", emoji: "🎨" },
    ],
  },
  {
    label: "Self-care & style",
    options: [
      { value: "hair_and_beauty", label: "Hair & beauty", emoji: "💅" },
      { value: "fashion", label: "Fashion", emoji: "👗" },
      { value: "gym", label: "Gym", emoji: "🏋️" },
    ],
  },
];

/**
 * Toggles `value` in a multi-select answer. "No debt" can't be picked with a
 * debt: choosing either clears the other.
 */
export function toggle<T extends string>(
  values: readonly T[],
  value: T,
  exclusive: readonly T[] = [],
): T[] {
  if (values.includes(value)) return values.filter((v) => v !== value);
  if (exclusive.includes(value)) return [value];
  return [...values.filter((v) => !exclusive.includes(v)), value];
}

/**
 * The checklist's middle row on "Building your plan": what the plan does
 * about debt, or savings without any.
 */
export function debtLine(debts: readonly Debt[]): string {
  const owed = debts.filter((d) => d !== "none");
  if (owed.length === 1) {
    const label = debtOptions.find((o) => o.value === owed[0])?.label;
    return `${label} payments`;
  }
  if (owed.length > 1) return "Debt payments";
  return "Savings goals";
}
