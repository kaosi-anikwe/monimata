// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { onlineManager } from "@tanstack/react-query";

import { waitUntilOnline } from "../online";

afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

test("carries on as soon as the connection is back", async () => {
  onlineManager.setOnline(false);
  let done = false;
  const waiting = waitUntilOnline().then(() => {
    done = true;
  });
  await Promise.resolve();
  expect(done).toBe(false);
  onlineManager.setOnline(true);
  await waiting;
  expect(done).toBe(true);
});

test("gives up when it stays offline", async () => {
  jest.useFakeTimers();
  onlineManager.setOnline(false);
  const waiting = waitUntilOnline(3000);
  jest.advanceTimersByTime(3000);
  await expect(waiting).resolves.toBeUndefined();
  expect(onlineManager.hasListeners()).toBe(false);
});
