import { fireEvent, render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Fab } from "../Fab";

test("a labelled button that takes a press", async () => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <Fab accessibilityLabel="Add transaction" onPress={onPress} />
    </ThemeProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add transaction" }),
  );
  expect(onPress).toHaveBeenCalledTimes(1);
});
