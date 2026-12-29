// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { SearchLg } from "@untitledui/icons/SearchLg";
import { XCircle } from "@untitledui/icons/XCircle";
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
import { radius, sizes, space } from "../tokens";
import { Icon } from "./Icon";

export type SearchFieldProps = Omit<
  TextInputProps,
  "style" | "value" | "onChangeText" | "placeholderTextColor"
> & {
  value: string;
  onChangeText: (text: string) => void;
  /** e.g. "Search payees". Also the accessibility label. */
  placeholder: string;
  style?: StyleProp<ViewStyle>;
};

/** Grey rounded search box with a magnifier and a clear button. */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  style,
  ...inputProps
}: SearchFieldProps) {
  const { colors, textStyles } = useTheme();
  return (
    <View
      style={[styles.box, { backgroundColor: colors.background.subtle }, style]}
    >
      <Icon icon={SearchLg} size="md" tone="secondary" />
      <TextInput
        accessibilityRole="search"
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text.secondary}
        selectionColor={colors.text.brand}
        returnKeyType="search"
        autoCorrect={false}
        style={[
          textStyles.bodyLarge,
          styles.input,
          { color: colors.text.primary },
        ]}
        {...inputProps}
      />
      {value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={space[3]}
          onPress={() => onChangeText("")}
        >
          <Icon icon={XCircle} size="md" tone="secondary" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: sizes.searchField,
    borderRadius: radius.md,
    borderCurve: "continuous",
    paddingHorizontal: space[3],
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
  input: {
    flex: 1,
    paddingVertical: space[2],
    margin: 0,
  },
});
