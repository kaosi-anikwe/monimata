import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { Eye } from "@untitledui/icons/Eye";
import { EyeOff } from "@untitledui/icons/EyeOff";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space, textStyles } from "../tokens";
import { Icon, type UntitledIcon } from "./Icon";
import { Text } from "./Text";

type FieldChromeProps = {
  label: string;
  focused?: boolean;
  error?: string;
  trailing?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** The 60pt bordered box with a small label on top, shared by both fields. */
function FieldChrome({
  label,
  focused,
  error,
  trailing,
  children,
  style,
}: FieldChromeProps) {
  const { colors } = useTheme();
  const borderColor = error
    ? colors.text.danger
    : focused
      ? colors.text.brand
      : colors.border.default;
  return (
    <View style={[styles.wrapper, style]}>
      <View
        style={[
          styles.box,
          { backgroundColor: colors.background.card, borderColor },
        ]}
      >
        <View style={styles.column}>
          <Text
            variant="caption"
            tone="secondary"
            importantForAccessibility="no"
            accessibilityElementsHidden
          >
            {label}
          </Text>
          {children}
        </View>
        {trailing}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export type TextFieldProps = Omit<
  TextInputProps,
  "style" | "placeholderTextColor" | "secureTextEntry"
> & {
  label: string;
  /** Hides the value and adds a show/hide toggle (passwords). */
  secure?: boolean;
  /** Shown under the field; also turns the border red. */
  error?: string;
  style?: StyleProp<ViewStyle>;
};

/** Text input with its label inside the box (Figma "Auth Field"). */
export function TextField({
  label,
  secure = false,
  error,
  style,
  onFocus,
  onBlur,
  ...inputProps
}: TextFieldProps) {
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  const toggle = secure ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        hidden ? `Show ${label.toLowerCase()}` : `Hide ${label.toLowerCase()}`
      }
      hitSlop={space[3]}
      onPress={() => setHidden((h) => !h)}
    >
      <Icon icon={hidden ? Eye : EyeOff} size="md" tone="secondary" />
    </Pressable>
  ) : null;

  return (
    <Pressable onPress={() => input.current?.focus()} accessible={false}>
      <FieldChrome
        label={label}
        focused={focused}
        error={error}
        trailing={toggle}
        style={style}
      >
        <TextInput
          ref={input}
          accessibilityLabel={label}
          accessibilityHint={error}
          placeholderTextColor={colors.text.secondary}
          secureTextEntry={secure && hidden}
          selectionColor={colors.text.brand}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: colors.text.primary }]}
          {...inputProps}
        />
      </FieldChrome>
    </Pressable>
  );
}

export type SelectFieldProps = {
  label: string;
  /** Current value; `placeholder` shows when empty. */
  value?: string;
  placeholder?: string;
  onPress: () => void;
  /** Trailing icon: ChevronRight by default, Calendar for dates, ChevronDown for menus. */
  icon?: UntitledIcon;
  error?: string;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Looks like a TextField but opens a picker, sheet or date picker. */
export function SelectField({
  label,
  value,
  placeholder,
  onPress,
  icon = ChevronRight,
  error,
  disabled = false,
  testID,
  style,
}: SelectFieldProps) {
  const empty = !value;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${empty ? (placeholder ?? "not set") : value}`}
      accessibilityHint={error}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        disabled && styles.disabled,
        !disabled && pressed && { opacity: 0.7 },
      ]}
    >
      <FieldChrome
        label={label}
        error={error}
        trailing={<Icon icon={icon} size="md" tone="secondary" />}
        style={style}
      >
        <Text
          variant="body"
          tone={empty ? "secondary" : "primary"}
          numberOfLines={1}
        >
          {empty ? (placeholder ?? " ") : value}
        </Text>
      </FieldChrome>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[1] },
  box: {
    minHeight: sizes.field,
    borderWidth: 1,
    borderRadius: radius.md,
    borderCurve: "continuous",
    paddingHorizontal: space[4],
    paddingVertical: space[2.5],
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
  column: { flex: 1, gap: space[1] },
  input: { ...textStyles.body, padding: 0, margin: 0 },
  disabled: { opacity: 0.4 },
});
