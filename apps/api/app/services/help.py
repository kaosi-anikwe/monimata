# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""What Help shows, from the website's Sanity project.

The team writes articles and answers there as Portable Text. This turns them
into the blocks in ``app.schemas.help``: anything else in them is left out, so
a new kind of block in Sanity can't break an app that doesn't know it.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from typing import Any
from urllib.parse import urljoin

from app.core.config import settings
from app.schemas.help import (
    Article,
    ArticleSection,
    ArticleSummary,
    Block,
    CalloutBlock,
    CodeBlock,
    Cover,
    Help,
    ImageBlock,
    Question,
    Span,
    TextBlock,
    Video,
    VideoBlock,
)
from app.services.sanity import groq_query

# The section Help leads with, in the order its articles were first published:
# getting started comes before the rest. Others show their latest first.
_GUIDES = "guides"

# The team chooses in Sanity which categories and questions the app shows.
_ARTICLES = (
    "_type == 'post' && category->showOnMobile == true"
    " && defined(slug.current) && publishedAt <= now()"
)
_FIELDS = """
  title,
  "slug": slug.current,
  excerpt,
  "category": category->{name, "slug": slug.current},
  "cover": mainImage.asset->url,
  "words": count(string::split(pt::text(body), " ")),
"""
_HELP_QUERY = f"""{{
  "videos": *[_type == "video" && publishedAt <= now()] | order(publishedAt desc) {{
    "id": _id, title, url, description
  }},
  "articles": *[{_ARTICLES}] | order(publishedAt asc) {{
    {_FIELDS}
    "videos": body[_type == "videoEmbed"].url
  }},
  "questions": *[_type == "faq" && showOnMobile == true] | order(order asc) {{
    "id": _id, question, answer
  }}
}}"""
_ARTICLE_QUERY = f"""*[{_ARTICLES} && slug.current == $slug][0] {{
  {_FIELDS}
  body[]{{
    ...,
    _type == "image" => {{
      "url": asset->url,
      "width": asset->metadata.dimensions.width,
      "height": asset->metadata.dimensions.height
    }}
  }}
}}"""

_YOUTUBE = re.compile(
    r"(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^#]*&)?v=|embed/|shorts/|live/)|youtu\.be/)"
    r"([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])"
)
_STYLES = {"h2": "h2", "h3": "h3", "h4": "h4", "blockquote": "quote"}
_TONES = {"info", "warning", "tip", "note"}
# Wide enough for a phone's screen, however sharp, and no bigger.
_IMAGE_WIDTH = 1200
_COVER_SIZES = {"large": (1200, 675), "small": (360, 203)}
_WORDS_A_MINUTE = 200


async def fetch_help() -> Help:
    found = await groq_query(_HELP_QUERY) or {}
    sections: dict[str, ArticleSection] = {}
    for raw in found.get("articles") or []:
        category = raw["category"]
        section = sections.setdefault(
            category["slug"], ArticleSection(title=category["name"], articles=[])
        )
        section.articles.append(
            ArticleSummary(
                **_about(raw), has_video=any(_youtube_id(url) for url in raw.get("videos") or [])
            )
        )
    for slug, section in sections.items():
        if slug != _GUIDES:
            section.articles.reverse()
    return Help(
        videos=[
            Video(
                id=raw["id"],
                youtube_id=youtube_id,
                title=raw["title"],
                description=raw.get("description"),
            )
            for raw in found.get("videos") or []
            if (youtube_id := _youtube_id(raw.get("url")))
        ],
        sections=[
            section
            for slug, section in sorted(
                sections.items(), key=lambda item: (item[0] != _GUIDES, item[1].title)
            )
        ],
        questions=[
            Question(id=raw["id"], question=raw["question"], answer=read_blocks(raw.get("answer")))
            for raw in found.get("questions") or []
        ],
    )


async def fetch_article(slug: str) -> Article | None:
    raw = await groq_query(_ARTICLE_QUERY, {"slug": slug})
    if not raw:
        return None
    body = read_blocks(raw.get("body"))
    return Article(
        **_about(raw),
        has_video=any(block.type == "video" for block in body),
        url=f"{settings.SITE_URL}/{raw['category']['slug']}/{raw['slug']}/",
        body=body,
    )


def _about(raw: dict[str, Any]) -> dict[str, Any]:
    """What an article and its place in a list both say."""
    cover = raw.get("cover")
    return {
        "slug": raw["slug"],
        "title": raw["title"],
        "excerpt": raw.get("excerpt"),
        "cover": Cover(
            **{
                size: f"{cover}?w={width}&h={height}&fit=crop&auto=format"
                for size, (width, height) in _COVER_SIZES.items()
            }
        )
        if cover
        else None,
        "minutes": max(1, round((raw.get("words") or 0) / _WORDS_A_MINUTE)),
    }


def read_blocks(body: list[dict[str, Any]] | None) -> list[Block]:
    """Portable Text as the app's blocks, with each list's items numbered."""
    return list(_read(body or []))


def _read(body: list[dict[str, Any]]) -> Iterator[Block]:
    # How far each level of the list being read has counted.
    counts: dict[int, int] = {}
    for raw in body:
        kind = raw.get("_type")
        if kind != "block" or not raw.get("listItem"):
            counts = {}
        if kind == "block":
            spans = list(_spans(raw))
            if not "".join(span.text for span in spans).strip():
                continue
            level, marker = 0, None
            if raw.get("listItem"):
                level = max(1, raw.get("level") or 1)
                # An item further out ends the lists inside the one before it.
                counts = {at: n for at, n in counts.items() if at <= level}
                marker = "•"
                if raw["listItem"] == "number":
                    counts[level] = counts.get(level, 0) + 1
                    marker = f"{counts[level]}."
            yield TextBlock(
                type="text",
                style=_STYLES.get(raw.get("style") or "", "normal"),  # type: ignore[arg-type]
                marker=marker,
                level=level,
                spans=spans,
            )
        elif kind == "image" and raw.get("url") and raw.get("width") and raw.get("height"):
            yield ImageBlock(
                type="image",
                url=f"{raw['url']}?w={_IMAGE_WIDTH}&fit=max&auto=format",
                width=raw["width"],
                height=raw["height"],
                alt=raw.get("alt"),
                caption=raw.get("caption"),
            )
        elif kind == "callout" and raw.get("text"):
            tone = raw.get("type")
            yield CalloutBlock(
                type="callout", tone=tone if tone in _TONES else "info", text=raw["text"]
            )
        elif kind == "codeBlock" and raw.get("code"):
            yield CodeBlock(type="code", code=raw["code"])
        elif kind == "videoEmbed" and (youtube_id := _youtube_id(raw.get("url"))):
            yield VideoBlock(type="video", youtube_id=youtube_id, caption=raw.get("caption"))


def _spans(block: dict[str, Any]) -> Iterator[Span]:
    links = {
        mark["_key"]: _link(mark.get("href"))
        for mark in block.get("markDefs") or []
        if mark.get("_type") == "link"
    }
    for child in block.get("children") or []:
        if not child.get("text"):
            continue
        marks = child.get("marks") or []
        yield Span(
            text=child["text"],
            bold="strong" in marks,
            italic="em" in marks,
            underline="underline" in marks,
            strike="strike-through" in marks,
            code="code" in marks,
            href=next((links[mark] for mark in marks if links.get(mark)), None),
        )


def _link(href: str | None) -> str | None:
    """A whole address, or ``None`` for one the app shouldn't open."""
    address = urljoin(f"{settings.SITE_URL}/", (href or "").strip())
    return address if href and address.startswith(("https://", "http://", "mailto:")) else None


def _youtube_id(url: str | None) -> str | None:
    found = _YOUTUBE.search(url or "")
    return found.group(1) if found else None
