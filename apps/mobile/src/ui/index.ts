// Public entry point of the design system. Features import from "@/ui" only.

// Primitives
export { Amount, type AmountProps } from "./primitives/Amount";
export {
  Avatar,
  initials,
  type AvatarProps,
  type AvatarSize,
} from "./primitives/Avatar";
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
export { Icon, type IconProps, type UntitledIcon } from "./primitives/Icon";
export { IconButton, type IconButtonProps } from "./primitives/IconButton";
export { IconTile, type IconTileProps } from "./primitives/IconTile";
export { OptionRow, type OptionRowProps } from "./primitives/OptionRow";
export { ProgressBar, type ProgressBarProps } from "./primitives/ProgressBar";
export {
  ProgressRing,
  type ProgressRingProps,
} from "./primitives/ProgressRing";
export type { ProgressTone } from "./primitives/progressTone";
export { SearchField, type SearchFieldProps } from "./primitives/SearchField";
export {
  SegmentedPill,
  type SegmentedOption,
  type SegmentedPillProps,
} from "./primitives/SegmentedPill";
export { Switch, type SwitchProps } from "./primitives/Switch";
export { Text, type TextProps, type TextTone } from "./primitives/Text";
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
export { EmptyState, type EmptyStateProps } from "./patterns/EmptyState";
export { ListGroup, type ListGroupProps } from "./patterns/ListGroup";
export { ListRow, type ListRowProps } from "./patterns/ListRow";
export {
  SheetScaffold,
  type SheetScaffoldProps,
} from "./patterns/SheetScaffold";

// Theme and tokens
export { ThemeProvider, useTheme, type Theme } from "./theme/ThemeProvider";
export * from "./tokens";

// Haptics for moments outside a control (a sign-in that went through).
export { successFeedback } from "./internal/feedback";
