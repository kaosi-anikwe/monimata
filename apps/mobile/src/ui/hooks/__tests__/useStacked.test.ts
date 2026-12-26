// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { renderHook } from "@testing-library/react-native";
import { Dimensions } from "react-native";

import { useStacked } from "../useStacked";

afterEach(() => jest.restoreAllMocks());

test.each([
  [1.3, false],
  [1.5, true],
  [2, true],
])("at font scale %d, stacks: %s", async (fontScale, stacked) => {
  jest
    .spyOn(Dimensions, "get")
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
  const { result } = await renderHook(() => useStacked());
  expect(result.current).toBe(stacked);
});
