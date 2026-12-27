// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What each widget says before the app has given it anything. Bundled with
 * their layouts, where only relative imports work. */
import { widgetColors } from "./colors";
import type { WidgetName, WidgetProps, WidgetView } from "./types";

const link = (path: string) => `monimata-mobile://${path}`;

export const TITLES: Record<WidgetName, string> = {
  ToReview: "To review",
  Available: "Ready to Assign",
  TopPriorities: "Top priorities",
  QuickCapture: "Add transaction",
  EverydaySpendings: "Everyday Spendings",
};

export const quickCapture: WidgetView = {
  title: TITLES.QuickCapture,
  url: link("add-transaction"),
  actions: [
    { label: "Add", icon: "plus", url: link("add-transaction") },
    {
      label: "Receipt",
      icon: "receipt",
      url: link("add-transaction?receipt=1"),
    },
  ],
};

export function starting(name: WidgetName): WidgetProps {
  const view =
    name === "QuickCapture"
      ? quickCapture
      : {
          title: TITLES[name],
          url: link(""),
          line: "Open MoniMata to get started.",
        };
  return { ...view, colors: widgetColors };
}
