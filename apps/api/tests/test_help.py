# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Help: what the team writes in Sanity, as blocks the app can draw."""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core import redis_client
from app.core.config import settings
from app.services import sanity
from app.services.help import read_blocks


def _text(text: str, **block: Any) -> dict:
    return {
        "_type": "block",
        "style": "normal",
        "markDefs": [],
        "children": [{"_type": "span", "marks": [], "text": text}],
        **block,
    }


def _post(slug: str, category: str = "guides", **fields: Any) -> dict:
    return {
        "slug": slug,
        "title": slug.title(),
        "excerpt": None,
        "category": {"name": category.title(), "slug": category},
        **fields,
    }


@pytest.fixture
def groq() -> Iterator[AsyncMock]:
    with patch("app.services.help.groq_query", new_callable=AsyncMock) as query:
        yield query


@pytest.fixture(autouse=True)
def saved(monkeypatch: pytest.MonkeyPatch) -> dict[str, str]:
    """What the routes keep in Redis."""
    kept: dict[str, str] = {}
    redis = MagicMock()
    redis.get = AsyncMock(side_effect=kept.get)
    redis.set = AsyncMock(side_effect=lambda key, value, ex: kept.update({key: value}))
    monkeypatch.setattr(redis_client, "_async_redis_client", redis)
    return kept


class TestHelp:
    def test_anyone_can_read_it(self, unauth_client: TestClient, groq: AsyncMock):
        groq.return_value = {
            "videos": [
                {"id": "v1", "title": "A tour", "url": "https://youtu.be/abcdefghijk"},
                {"id": "v2", "title": "Elsewhere", "url": "https://vimeo.com/1"},
            ],
            "articles": [
                _post("start", videos=["https://youtu.be/abcdefghijk"]),
                _post("older-post", "blog", videos=None),
                _post(
                    "alerts",
                    excerpt="Set up alerts.",
                    cover="https://cdn.sanity.io/a.png",
                    words=700,
                ),
                _post("newer-post", "blog"),
            ],
            "questions": [{"id": "q1", "question": "What is it?", "answer": [_text("A budget.")]}],
        }
        answer = unauth_client.get("/help").json()

        # Only what the app's player can play.
        assert answer["videos"] == [
            {"id": "v1", "youtube_id": "abcdefghijk", "title": "A tour", "description": None}
        ]
        # The guides first, from the start; then the latest posts.
        assert [(s["title"], [a["slug"] for a in s["articles"]]) for s in answer["sections"]] == [
            ("Guides", ["start", "alerts"]),
            ("Blog", ["newer-post", "older-post"]),
        ]
        first = answer["sections"][0]["articles"][0]
        assert first["has_video"] is True
        assert (first["cover"], first["minutes"]) == (None, 1)
        assert answer["sections"][0]["articles"][1] == {
            "slug": "alerts",
            "title": "Alerts",
            "excerpt": "Set up alerts.",
            "cover": {
                "large": "https://cdn.sanity.io/a.png?w=1200&h=675&fit=crop&auto=format",
                "small": "https://cdn.sanity.io/a.png?w=360&h=203&fit=crop&auto=format",
            },
            "minutes": 4,
            "has_video": False,
        }
        [question] = answer["questions"]
        assert question["question"] == "What is it?"
        assert question["answer"][0]["spans"][0]["text"] == "A budget."

    def test_it_asks_sanity_once_while_the_answer_is_kept(
        self, unauth_client: TestClient, groq: AsyncMock
    ):
        groq.return_value = {"articles": [], "questions": []}
        assert unauth_client.get("/help").json() == unauth_client.get("/help").json()
        groq.assert_awaited_once()

    def test_it_says_so_when_sanity_cant_be_reached(
        self, unauth_client: TestClient, groq: AsyncMock, saved: dict[str, str]
    ):
        groq.side_effect = httpx.ConnectError("no route")
        assert unauth_client.get("/help").status_code == 502
        assert saved == {}


class TestArticle:
    def test_an_article_and_its_place_on_the_website(
        self, unauth_client: TestClient, groq: AsyncMock
    ):
        groq.return_value = _post("start", body=[_text("Hello")])
        article = unauth_client.get("/help/articles/start").json()
        assert article["url"] == "https://monimata.ng/guides/start/"
        assert [block["type"] for block in article["body"]] == ["text"]
        assert groq.await_args.args[1] == {"slug": "start"}

    def test_one_that_isnt_there(
        self, unauth_client: TestClient, groq: AsyncMock, saved: dict[str, str]
    ):
        groq.return_value = None
        assert unauth_client.get("/help/articles/gone").status_code == 404
        assert saved == {}


class TestBlocks:
    def test_lists_count_their_own_items(self):
        def item(kind: str, level: int = 1) -> dict:
            return _text("x", listItem=kind, level=level)

        blocks = read_blocks(
            [
                item("number"),
                item("number", 2),
                item("number", 2),
                item("number"),
                item("number", 2),
                item("bullet", 2),
                item("number"),
                _text("And then"),
                item("number"),
            ]
        )
        assert [(b.marker, b.level) for b in blocks if b.type == "text"] == [
            ("1.", 1),
            ("1.", 2),
            ("2.", 2),
            ("2.", 1),
            ("1.", 2),
            ("•", 2),
            ("3.", 1),
            (None, 0),
            ("1.", 1),
        ]

    @pytest.mark.parametrize(
        ("href", "address"),
        [
            ("https://example.com/a", "https://example.com/a"),
            ("/guides/start", "https://monimata.ng/guides/start"),
            ("mailto:support@monimata.ng", "mailto:support@monimata.ng"),
            ("javascript:alert(1)", None),
            ("", None),
            (None, None),
        ],
    )
    def test_marks_and_links(self, href: str | None, address: str | None):
        [block] = read_blocks(
            [
                _text(
                    "",
                    markDefs=[{"_key": "k1", "_type": "link", "href": href}],
                    children=[
                        {"_type": "span", "text": "Read "},
                        {"_type": "span", "text": "this", "marks": ["strong", "k1"]},
                        {"_type": "span", "text": ""},
                    ],
                )
            ]
        )
        assert block.type == "text"
        plain, link = block.spans
        assert (plain.text, plain.bold, plain.href) == ("Read ", False, None)
        assert (link.text, link.bold, link.href) == ("this", True, address)

    def test_everything_else_an_article_can_hold(self):
        blocks = read_blocks(
            [
                _text("Steps", style="h2"),
                _text("Odd", style="h1"),
                {
                    "_type": "image",
                    "url": "https://cdn.sanity.io/a.png",
                    "width": 800,
                    "height": 600,
                    "alt": "A plan",
                },
                {"_type": "callout", "type": "tip", "text": "Try it."},
                {"_type": "callout", "type": "shout", "text": "Hey."},
                {"_type": "codeBlock", "code": "x = 1", "language": "python"},
            ]
        )
        assert [b.model_dump(exclude_none=True) for b in blocks[2:]] == [
            {
                "type": "image",
                "url": "https://cdn.sanity.io/a.png?w=1200&fit=max&auto=format",
                "width": 800,
                "height": 600,
                "alt": "A plan",
            },
            {"type": "callout", "tone": "tip", "text": "Try it."},
            {"type": "callout", "tone": "info", "text": "Hey."},
            {"type": "code", "code": "x = 1"},
        ]
        assert [b.style for b in blocks[:2] if b.type == "text"] == ["h2", "normal"]

    @pytest.mark.parametrize(
        ("url", "youtube_id"),
        [
            ("https://www.youtube.com/watch?v=abcdefghij1", "abcdefghij1"),
            ("https://m.youtube.com/watch?app=x&v=abcdefghij1&t=3", "abcdefghij1"),
            ("https://youtu.be/abcdefghij1?si=x", "abcdefghij1"),
            ("https://www.youtube.com/shorts/abcdefghij1", "abcdefghij1"),
            ("https://vimeo.com/123456", None),
            (None, None),
        ],
    )
    def test_videos_are_youtubes(self, url: str | None, youtube_id: str | None):
        blocks = read_blocks([{"_type": "videoEmbed", "url": url}])
        assert [b.youtube_id for b in blocks if b.type == "video"] == (
            [youtube_id] if youtube_id else []
        )

    def test_what_the_app_cant_draw_is_left_out(self):
        assert (
            read_blocks(
                [
                    {"_type": "poll", "text": "New here"},
                    {"_type": "image", "alt": "No picture chosen"},
                    _text("  "),
                ]
            )
            == []
        )
        assert read_blocks(None) == []


def test_drafts_are_never_asked_for(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "SANITY_API_TOKEN", "t0ken")
    client = MagicMock()
    client.get = AsyncMock(return_value=MagicMock(json=lambda: {"result": 1}))
    monkeypatch.setattr(sanity, "_client", client)
    assert asyncio.run(sanity.groq_query("*[0]")) == 1
    assert "perspective=published" in client.get.await_args.args[0]
