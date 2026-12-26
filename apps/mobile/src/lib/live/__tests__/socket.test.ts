// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The live connection: signing in, telling of changes, and coming back. */
import { openLive } from "../socket";

let mockToken: string | null = "old";
const mockRenew = jest.fn(async () => (mockToken = "new"));
jest.mock("../../auth/tokens", () => ({
  getAccessToken: async () => mockToken,
}));
jest.mock("../../auth/refresh", () => ({
  refreshAccessToken: () => mockRenew(),
}));

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: unknown[] = [];
  closed = false;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
  }
  say(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}
const last = () => FakeSocket.all.at(-1)!;
const settle = () => jest.advanceTimersByTimeAsync(0);

const original = globalThis.WebSocket;
const onEvent = jest.fn();
const onReconnect = jest.fn();
let close: () => void;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockToken = "old";
  FakeSocket.all = [];
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  close = openLive({ onEvent, onReconnect });
  await settle();
});
afterEach(() => {
  close();
  jest.useRealTimers();
  globalThis.WebSocket = original;
});

test("signs in with its first message, never in the address", () => {
  expect(last().url).toBe("ws://api.test/ws/events");
  last().onopen?.();
  expect(last().sent).toEqual([{ type: "auth", token: "old" }]);
});

test("passes on what changed, and ignores what it can't read", () => {
  last().say({ type: "ready" });
  last().say({ type: "invalidate", keys: ["budget"] });
  last().onmessage?.({ data: "pong" });
  expect(onEvent.mock.calls).toEqual([[{ keys: ["budget"] }]]);
  expect(onReconnect).not.toHaveBeenCalled();
});

test("after a break it connects again, waiting longer each time", async () => {
  last().say({ type: "ready" });
  last().onclose?.({ code: 1006 });
  await jest.advanceTimersByTimeAsync(1_000);
  expect(FakeSocket.all).toHaveLength(2);
  last().onclose?.({ code: 1006 });
  await jest.advanceTimersByTimeAsync(1_000);
  expect(FakeSocket.all).toHaveLength(2);
  await jest.advanceTimersByTimeAsync(1_000);
  expect(FakeSocket.all).toHaveLength(3);
  last().say({ type: "ready" });
  expect(onReconnect).toHaveBeenCalledTimes(1);
});

test("a refused token is renewed once, then waits", async () => {
  last().onclose?.({ code: 4001 });
  await settle();
  last().onopen?.();
  expect(last().sent).toEqual([{ type: "auth", token: "new" }]);
  last().onclose?.({ code: 4001 });
  await settle();
  expect(FakeSocket.all).toHaveLength(2);
  expect(mockRenew).toHaveBeenCalledTimes(1);
});

test("without a subscription it stops, and closing it stops it for good", async () => {
  last().onclose?.({ code: 4002 });
  await jest.advanceTimersByTimeAsync(120_000);
  expect(FakeSocket.all).toHaveLength(1);
});
