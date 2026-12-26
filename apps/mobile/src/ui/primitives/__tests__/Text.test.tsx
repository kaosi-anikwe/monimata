// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { colorSchemes, textStyles } from "../../tokens";
import { Text } from "../Text";

const styleOf = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style);

test("defaults to bodyMedium in the primary tone", async () => {
  await render(<Text>Hello</Text>);
  expect(styleOf("Hello")).toMatchObject({
    ...textStyles.bodyMedium,
    color: colorSchemes.light.text.primary,
  });
});

test("applies the variant and tone", async () => {
  await render(
    <Text variant="titleMedium" tone="danger">
      Overspent
    </Text>,
  );
  expect(styleOf("Overspent")).toMatchObject({
    ...textStyles.titleMedium,
    color: colorSchemes.light.text.danger,
  });
});

test("each style has an emphasized twin, heavier at the same size", async () => {
  expect(textStyles.bodyLargeEmphasized).toMatchObject({
    fontSize: textStyles.bodyLarge.fontSize,
    lineHeight: textStyles.bodyLarge.lineHeight,
    fontFamily: "Manrope-Medium",
  });
  expect(textStyles.titleMediumEmphasized.fontFamily).toBe("Manrope-SemiBold");
});

test("uses the dark tokens inside a dark provider", async () => {
  await render(
    <ThemeProvider scheme="dark">
      <Text tone="secondary">Caption</Text>
    </ThemeProvider>,
  );
  expect(styleOf("Caption").color).toBe(colorSchemes.dark.text.secondary);
});

test("lets callers adjust layout last", async () => {
  await render(<Text style={{ marginTop: 4 }}>Spaced</Text>);
  expect(styleOf("Spaced").marginTop).toBe(4);
});
