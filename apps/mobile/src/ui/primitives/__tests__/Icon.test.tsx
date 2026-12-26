// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Home05 } from "@untitledui/icons/Home05";
import { render, screen } from "@testing-library/react-native";

import { colorSchemes } from "../../tokens";
import { Icon } from "../Icon";

test("renders an Untitled UI icon as a native svg in the tone colour", async () => {
  await render(<Icon icon={Home05} tone="brand" accessibilityLabel="Home" />);
  const icon = screen.getByLabelText("Home");
  expect(icon.props.style).toEqual(
    expect.arrayContaining([{ width: 20, height: 20 }]),
  );
  expect(JSON.stringify(icon)).toContain(colorSchemes.light.text.brand);
});

test("is hidden from screen readers when it has no label", async () => {
  await render(<Icon icon={Home05} />);
  expect(screen.queryByRole("image")).toBeNull();
});
