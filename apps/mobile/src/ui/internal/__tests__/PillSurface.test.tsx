// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render, screen } from "@testing-library/react-native";

import { ThemeProvider } from "../../theme/ThemeProvider";
import { colorSchemes } from "../../tokens";
import { PillSurface } from "../PillSurface";

const mockGlass = { design: true, api: true };
jest.mock("expo-glass-effect", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return {
    GlassView: (props: object) =>
      createElement(View, { ...props, testID: "glass" }),
    isLiquidGlassAvailable: () => mockGlass.design,
    isGlassEffectAPIAvailable: () => mockGlass.api,
  };
});

const show = (part: "track" | "selected") =>
  render(
    <ThemeProvider>
      <PillSurface part={part} />
    </ThemeProvider>,
  );

test("iOS: glass, tinted lime for the chosen segment only", async () => {
  Object.assign(mockGlass, { design: true, api: true });
  const { unmount } = await show("selected");
  expect(screen.getByTestId("glass").props.tintColor).toBe(
    colorSchemes.light.accent.lime,
  );
  await unmount();
  await show("track");
  expect(screen.getByTestId("glass").props.tintColor).toBeUndefined();
});

test.each([
  ["before iOS 26", { design: false, api: false }],
  ["on an iOS 26 beta without the API", { design: true, api: false }],
])("iOS: flat lime %s", async (_, glass) => {
  Object.assign(mockGlass, glass);
  await show("selected");
  expect(screen.queryByTestId("glass")).toBeNull();
  expect(screen.toJSON()).toHaveStyle({
    backgroundColor: colorSchemes.light.accent.lime,
  });
});
