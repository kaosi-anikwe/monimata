// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, render } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { Fab } from "../Fab.android";

type ButtonProps = { modifiers: unknown[]; onClick: () => void };
const mockButton = jest.fn((_props: ButtonProps) => null);

// Compose's own views exist only on a device; what they're given is ours.
jest.mock("@expo/ui/jetpack-compose", () => ({
  FloatingActionButton: Object.assign(
    (props: ButtonProps) => mockButton(props),
    { Icon: () => null },
  ),
  Host: ({ children }: { children: ReactNode }) => children,
  Icon: () => null,
}));
jest.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  semantics: (said: object) => ({ semantics: said }),
}));

test("Compose's own button has the label, and presses it", async () => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <Fab accessibilityLabel="Add transaction" onPress={onPress} />
    </ThemeProvider>,
  );
  const button = mockButton.mock.lastCall![0];
  expect(button.modifiers).toEqual([
    { semantics: { contentDescription: "Add transaction" } },
  ]);
  await act(async () => button.onClick());
  expect(onPress).toHaveBeenCalledTimes(1);
});
