// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

// Public entry point of the design system. Features import from "@/ui" only.

// Primitives
export { Amount, type AmountProps } from "./primitives/Amount";
export { AmountField, type AmountFieldProps } from "./primitives/AmountField";
export {
  Avatar,
  initials,
  type AvatarProps,
  type AvatarSize,
} from "./primitives/Avatar";
export {
  AverageKey,
  BarChart,
  ChartKey,
  type BarChartProps,
  type ChartColumn,
  type ChartTone,
} from "./primitives/BarChart";
export { Badge, type BadgeProps, type BadgeTone } from "./primitives/Badge";
export {
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonVariant,
} from "./primitives/Button";
export { Card, type CardProps } from "./primitives/Card";
export { Chip, type ChipProps } from "./primitives/Chip";
export { Divider } from "./primitives/Divider";
export { HideAmounts, type HideAmountsProps } from "./primitives/HideAmounts";
export { Icon, type IconProps, type UntitledIcon } from "./primitives/Icon";
export { IconButton, type IconButtonProps } from "./primitives/IconButton";
export { IconTile, type IconTileProps } from "./primitives/IconTile";
export { OptionRow, type OptionRowProps } from "./primitives/OptionRow";
export { Emoji, type EmojiProps } from "./primitives/Emoji";
export { FundingBar, type FundingBarProps } from "./primitives/FundingBar";
export { ProgressBar, type ProgressBarProps } from "./primitives/ProgressBar";
export {
  SegmentGauge,
  type GaugeSegment,
  type SegmentGaugeProps,
} from "./primitives/SegmentGauge";
export {
  ProgressRing,
  type ProgressRingProps,
} from "./primitives/ProgressRing";
export type { ProgressTone } from "./primitives/progressTone";
export { Fab, type FabProps } from "./primitives/Fab";
export { FAB_CLEARANCE } from "./primitives/Fab.types";
export { SearchField, type SearchFieldProps } from "./primitives/SearchField";
export {
  SegmentedPill,
  type SegmentedOption,
  type SegmentedPillProps,
} from "./primitives/SegmentedPill";
export { Switch, type SwitchProps } from "./primitives/Switch";
export { Text, type TextProps, type TextTone } from "./primitives/Text";
export { TimeField, type TimeFieldProps } from "./primitives/TimeField";
export { DateField, type DateFieldProps } from "./primitives/DateField";
export {
  DateTimeField,
  type DateTimeFieldProps,
} from "./primitives/DateTimeField";
export { showDay } from "./primitives/DateField.types";
export {
  SelectField,
  TextField,
  type SelectFieldProps,
  type TextFieldProps,
} from "./primitives/TextField";

// Patterns
export { AvatarStack, type AvatarStackProps } from "./patterns/AvatarStack";
export {
  ChipGroup,
  type ChipGroupProps,
  type ChipOption,
} from "./patterns/ChipGroup";
export { Cover } from "./patterns/Cover";
export type { CoverProps } from "./patterns/Cover.types";
export {
  DisclosureRow,
  type DisclosureRowProps,
} from "./patterns/DisclosureRow";
export { EmptyState, type EmptyStateProps } from "./patterns/EmptyState";
export { ListGroup, type ListGroupProps } from "./patterns/ListGroup";
export {
  ChoiceGridRow,
  type ChoiceGridRowProps,
} from "./patterns/ChoiceGridRow";
export { ChoiceMenu, type ChoiceMenuProps } from "./patterns/ChoiceMenu";
export {
  ListItem,
  ListSubheader,
  type ListItemProps,
} from "./patterns/ListItem";
export {
  LIST_GAP,
  listItemShape,
  positionOf,
  useLeadingTile,
  type ListPosition,
} from "./internal/ListContainer";
export { ListRow, type ListRowProps } from "./patterns/ListRow";
export {
  Menu,
  type MenuItem,
  type MenuProps,
  type MenuSection,
} from "./patterns/Menu";
export { OfflineNote } from "./patterns/OfflineNote";
export { SettingRow, type SettingRowProps } from "./patterns/SettingRow";
export { ReorderList } from "./patterns/ReorderList";
export {
  moved,
  type ReorderItem,
  type ReorderListProps,
  type ReorderSection,
} from "./patterns/ReorderList.types";
export {
  Sheet,
  SheetEnd,
  sheetScroll,
  type SheetProps,
} from "./patterns/Sheet";
export { KeyboardScrollView } from "./patterns/KeyboardScrollView";
export {
  headerActions,
  type HeaderAction,
  type HeaderIcon,
} from "./patterns/headerActions";
export { useHideAmountsAction } from "./patterns/useHideAmountsAction";
export { stackHeader } from "./patterns/stackHeader";
export {
  Snackbar,
  SNACKBAR_ROOM,
  SnackbarSlot,
  useSnackbarBottom,
  type SnackbarProps,
} from "./patterns/Snackbar";
export { StatusBarFade } from "./patterns/StatusBarFade";
export {
  SwipeToDismiss,
  type SwipeToDismissProps,
} from "./patterns/SwipeToDismiss";

// Theme and tokens
export { useRolling } from "./hooks/useRolling";
export { useStacked } from "./hooks/useStacked";
export { ThemeProvider, useTheme, type Theme } from "./theme/ThemeProvider";
export * from "./tokens";
// `motion.easing` for Reanimated: timing functions, and strings for CSS
// transitions.
export { cssEasing, easing } from "./internal/motion";

// Haptics for moments outside a control (a sign-in that went through, a
// month picked in a grid of plain views).
export {
  impactFeedback,
  selectionFeedback,
  successFeedback,
} from "./internal/feedback";
