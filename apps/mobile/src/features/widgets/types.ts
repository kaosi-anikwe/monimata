// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What a home-screen widget is given to draw. Every widget has the same shape,
 * so one layout for each platform draws them all, and what they say is decided
 * in `views.ts`. It's stored as JSON, so it holds nothing else.
 */

/** The colours a widget draws with; a set for each of the phone's modes. */
export type WidgetColors = {
  background: string;
  primary: string;
  secondary: string;
  danger: string;
  warning: string;
  warningBar: string;
  track: string;
  lime: string;
  onLime: string;
  flame: string;
  unlit: string;
};

export type WidgetTone = "primary" | "danger" | "warning";

export type WidgetIcon = "plus" | "receipt";

export type WidgetRow = {
  id: string;
  name: string;
  amount: string;
  tone: WidgetTone;
  /** The bar under it, from 0 to 1. */
  bar?: { share: number; color: "lime" | "warning" };
  url: string;
};

export type WidgetView = {
  title: string;
  /** What a tap opens, except on a row or a button. */
  url: string;
  headline?: { text: string; tone: WidgetTone };
  line?: string;
  /** `day`: the one it's from. It's lit only on that day. */
  streak?: { text: string; lit: boolean; day: string };
  rows?: WidgetRow[];
  actions?: { label: string; icon: WidgetIcon; url: string }[];
  /** The month its amounts are of ("2026-12"): once it's over, it says so
   * instead of showing them. */
  month?: string;
};

export type WidgetProps = WidgetView & {
  colors: { light: WidgetColors; dark: WidgetColors };
  /** The phone's text size, 1 being the usual. */
  textScale?: number;
};

export const WIDGETS = [
  "ToReview",
  "Available",
  "TopPriorities",
  "QuickCapture",
  "EverydaySpendings",
] as const;
export type WidgetName = (typeof WIDGETS)[number];
