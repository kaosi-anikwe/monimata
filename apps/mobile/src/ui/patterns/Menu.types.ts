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
  /** Required: the trigger has no visible text. */
  accessibilityLabel: string;
  sections: MenuSection[];
  onSelect: (id: string) => void;
  testID?: string;
};
