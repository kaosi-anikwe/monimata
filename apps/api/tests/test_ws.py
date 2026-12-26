# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Live updates: who may listen, and that the token stays out of the address."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from jose import JWTError
from sqlalchemy.orm import Session
from starlette.websockets import WebSocketDisconnect

from tests.conftest import TEST_USER_ID, make_user


class _PubSub:
    """One event waiting on the user's channel, then nothing."""

    async def subscribe(self, channel: str) -> None:
        self.channel = channel

    async def unsubscribe(self, channel: str) -> None: ...

    async def listen(self):
        import asyncio

        yield {"type": "message", "data": '{"type": "invalidate", "keys": ["budget"]}'}
        await asyncio.sleep(60)


@pytest.fixture(autouse=True)
def _bus():
    async def close() -> None: ...

    bus = MagicMock()
    bus.pubsub.return_value = _PubSub()
    bus.aclose = close

    def decode(token: str) -> dict:
        if token != "good":
            raise JWTError
        return {"sub": TEST_USER_ID}

    with (
        patch("app.routers.ws.aioredis.from_url", return_value=bus),
        patch("app.routers.ws.decode_access_token", side_effect=decode),
    ):
        yield


def _closed_with(client: TestClient, first: object) -> int:
    with client.websocket_connect("/ws/events") as ws:
        ws.send_json(first)
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    return closed.value.code


def test_signs_in_with_the_first_message(client: TestClient, db: Session) -> None:
    make_user(db)
    with client.websocket_connect("/ws/events") as ws:
        ws.send_json({"type": "auth", "token": "good"})
        assert ws.receive_json() == {"type": "ready"}
        assert ws.receive_json() == {"type": "invalidate", "keys": ["budget"]}
        ws.send_text("ping")
        assert ws.receive_text() == "pong"


@pytest.mark.parametrize("first", [{"type": "auth", "token": "bad"}, {"type": "hello"}, []])
def test_closes_when_it_cannot_tell_who_it_is(
    client: TestClient, db: Session, first: object
) -> None:
    make_user(db)
    assert _closed_with(client, first) == 4001


def test_closes_without_a_subscription(client: TestClient, db: Session) -> None:
    make_user(db, subscribed=False)
    assert _closed_with(client, {"type": "auth", "token": "good"}) == 4002
