// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";

import type { UntitledIcon } from "../primitives/Icon";

export type MenuItem = {
  /** Passed to `onSelect`. */
  id: string;
  title: string;
  /** A choice: a checkmark shows beside the chosen one. */
  checked?: boolean;
  destructive?: boolean;
  disabled?: boolean;
};

export type MenuSection = {
  /** A section header (iOS shows it; Android separates sections by space). */
  title?: string;
  items: MenuItem[];
};

export type MenuProps = {
  /** The trigger's icon. Defaults to the platform's "more": ⋯ on iOS, ⋮ on Android. */
  icon?: UntitledIcon;
  /**
   * Draws the trigger instead of the round icon button: a plain view, such as
   * a settings row's current value and a chevron. The menu handles the press.
   */
  trigger?: ReactNode;
  /** The trigger without its circle: a button in Android's top app bar. */
  plain?: boolean;
  /** What the trigger opens, for screen readers ("Plan options", "Daily limit, 3 a day"). */
  accessibilityLabel: string;
  sections: MenuSection[];
  onSelect: (id: string) => void;
  testID?: string;
};
