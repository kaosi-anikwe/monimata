// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";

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

describe("line height at the system text size", () => {
  const at = async (os: "android" | "ios", fontScale: number) => {
    jest.replaceProperty(Platform, "OS", os);
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
    await render(
      <ThemeProvider scheme="light">
        <Text variant="titleLarge">Assign</Text>
        <Text variant="labelSmall" allowFontScaling={false}>
          14
        </Text>
      </ThemeProvider>,
    );
  };
  afterEach(() => jest.restoreAllMocks());

  test("is the token's at normal size", async () => {
    await at("android", 1);
    expect(styleOf("Assign").lineHeight).toBe(28);
  });

  test("is the font's own on Android above it, so nothing is cut off", async () => {
    await at("android", 2);
    expect(styleOf("Assign")).toMatchObject({ fontSize: 22 });
    expect(styleOf("Assign").lineHeight).toBeUndefined();
  });

  test("stays the token's on iOS, which scales it with the letters", async () => {
    await at("ios", 2);
    expect(styleOf("Assign").lineHeight).toBe(28);
  });

  test("stays the token's for text that doesn't scale", async () => {
    await at("android", 2);
    expect(styleOf("14").lineHeight).toBe(16);
  });
});
