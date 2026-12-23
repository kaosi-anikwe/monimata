import { render } from "@testing-library/react-native";

import { Fab } from "../Fab";

test("iOS: draws nothing, since the tab bar has the button", async () => {
  const view = await render(
    <Fab accessibilityLabel="Add transaction" onPress={() => {}} />,
  );
  expect(view.toJSON()).toBeNull();
});
