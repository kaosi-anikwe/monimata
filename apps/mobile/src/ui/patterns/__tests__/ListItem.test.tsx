import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Text } from "../../primitives/Text";
import { ListItem } from "../ListItem";

const height = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight;

test("a row is Material's height for its lines, and reads as one", async () => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <ListItem icon="🏠" title="Rent" accessibilityLabel="Rent" testID="one" />
      <ListItem
        icon="🏠"
        title="Rent"
        supporting="Zenith"
        trailing={<Text>−₦100</Text>}
        accessibilityLabel="Rent, minus 100 naira, Zenith"
        onPress={onPress}
        testID="two"
      />
    </ThemeProvider>,
  );
  expect(height("one")).toBe(56);
  expect(height("two")).toBe(72);
  await fireEvent.press(
    screen.getByRole("button", { name: "Rent, minus 100 naira, Zenith" }),
  );
  expect(onPress).toHaveBeenCalledTimes(1);
});
