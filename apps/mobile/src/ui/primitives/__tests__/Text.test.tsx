import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { colorSchemes, textStyles } from "../../tokens";
import { Text } from "../Text";

const styleOf = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style);

test("defaults to the body style in the primary tone", async () => {
  await render(<Text>Hello</Text>);
  expect(styleOf("Hello")).toMatchObject({
    ...textStyles.body,
    color: colorSchemes.light.text.primary,
  });
});

test("applies the variant and tone", async () => {
  await render(
    <Text variant="headline" tone="danger">
      Overspent
    </Text>,
  );
  expect(styleOf("Overspent")).toMatchObject({
    ...textStyles.headline,
    color: colorSchemes.light.text.danger,
  });
});

test("money styles use tabular figures", async () => {
  await render(<Text variant="display">₦12,000</Text>);
  expect(styleOf("₦12,000").fontVariant).toEqual(["tabular-nums"]);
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
