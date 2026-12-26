// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, renderHook } from "@testing-library/react-native";

import { useRolling } from "../useRolling";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("rolls to a new value, and jumps when the scope changes", async () => {
  const { result, rerender } = await renderHook(
    ({ value, scope }: { value: number; scope: string }) =>
      useRolling(value, scope, 600),
    { initialProps: { value: 0, scope: "2026-12" } },
  );
  expect(result.current).toEqual({ value: 0, from: 0, rolling: false });

  await rerender({ value: 10_000, scope: "2026-12" });
  expect(result.current.rolling).toBe(true);
  expect(result.current.value).toBe(0);

  await act(() => jest.advanceTimersByTime(200));
  expect(result.current.value).toBeGreaterThan(0);
  expect(result.current.value).toBeLessThan(10_000);

  await act(() => jest.advanceTimersByTime(600));
  expect(result.current).toEqual({ value: 10_000, from: 0, rolling: false });

  await rerender({ value: 3_000, scope: "2027-01" });
  expect(result.current).toEqual({ value: 3_000, from: 3_000, rolling: false });
});
