// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render } from "@testing-library/react-native";

import { Fab } from "../Fab";

test("iOS: draws nothing, since the tab bar has the button", async () => {
  const view = await render(
    <Fab accessibilityLabel="Add transaction" onPress={() => {}} />,
  );
  expect(view.toJSON()).toBeNull();
});
