// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The connection the API sends changes over: a bank alert arriving, a
 * statement read, a change made on another phone. It says only which data
 * changed; the app then reads it again.
 */
import { refreshAccessToken } from "../auth/refresh";
import { getAccessToken } from "../auth/tokens";
import { apiUrl } from "../config";

/** The token was refused: a new one may do. */
const UNAUTHORIZED = 4001;
/** The account has no subscription: trying again won't help. */
const NO_ACCESS = 4002;

const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 60_000;

export type LiveEvent = { keys: string[] };

type Handlers = {
  onEvent: (event: LiveEvent) => void;
  /** Connected again after a break, in which changes may have been missed. */
  onReconnect: () => void;
};

/** Connects and stays connected until the function it returns is called. */
export function openLive({ onEvent, onReconnect }: Handlers): () => void {
  if (!apiUrl) return () => {};
  const address = `${apiUrl.replace(/^http/, "ws")}/ws/events`;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let wait = FIRST_WAIT_MS;
  let connectedBefore = false;

  const later = () => {
    if (stopped) return;
    timer = setTimeout(() => void connect(), wait);
    wait = Math.min(wait * 2, LONGEST_WAIT_MS);
  };

  const connect = async (renew = false) => {
    let token: string | null;
    try {
      token = await (renew ? refreshAccessToken() : getAccessToken());
    } catch {
      later();
      return;
    }
    // No token: the session has ended, and signing in starts again.
    if (stopped || !token) return;
    const ws = new WebSocket(address);
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", token }));
    ws.onmessage = ({ data }) => {
      const message = read(data);
      if (message?.type === "ready") {
        wait = FIRST_WAIT_MS;
        if (connectedBefore) onReconnect();
        connectedBefore = true;
      } else if (message?.type === "invalidate" && message.keys) {
        onEvent({ keys: message.keys });
      }
    };
    ws.onclose = ({ code }) => {
      if (stopped || socket !== ws) return;
      socket = null;
      if (code === NO_ACCESS) return;
      // A second refusal in a row waits like any other failure.
      if (code === UNAUTHORIZED && !renew) void connect(true);
      else later();
    };
  };

  void connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
  };
}

function read(data: unknown): { type?: string; keys?: string[] } | null {
  try {
    return JSON.parse(String(data)) as { type?: string; keys?: string[] };
  } catch {
    return null;
  }
}
