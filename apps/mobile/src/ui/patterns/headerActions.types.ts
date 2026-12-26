// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { MenuSection } from "./Menu.types";

export type HeaderIcon =
  | "check"
  | "edit"
  | "eye"
  | "eyeOff"
  | "filter"
  | "plus"
  | "settings"
  | "share"
  | "trash"
  | "undo";

type Shared = {
  /** Required: a header button has no visible text. */
  accessibilityLabel: string;
  /** Also what iOS matches a button by when one screen slides over another. */
  testID: string;
};

export type HeaderButton = Shared & {
  icon: HeaderIcon;
  onPress: () => void;
  /** Red: it deletes something. */
  destructive?: boolean;
};

/** The platform's "more" (⋯ on iOS, ⋮ on Android), opening its own menu. */
export type HeaderMenu = Shared & {
  sections: MenuSection[];
  onSelect: (id: string) => void;
};

export type HeaderAction = HeaderButton | HeaderMenu;
