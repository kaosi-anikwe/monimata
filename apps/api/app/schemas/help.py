# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Help: articles and answers from Sanity, in the shapes the app can draw."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, Field


class Span(BaseModel):
    """A run of text that looks the same throughout."""

    text: str
    bold: bool
    italic: bool
    underline: bool
    strike: bool
    code: bool
    # A whole address, never a relative one.
    href: str | None


class TextBlock(BaseModel):
    """A paragraph, a heading, or one item of a list."""

    type: Literal["text"]
    style: Literal["normal", "h2", "h3", "h4", "quote"]
    # What stands before an item of a list: "•", or its number ("3.").
    marker: str | None
    # How deep a list the item is in, from 1. 0 outside one.
    level: int
    spans: list[Span]


class ImageBlock(BaseModel):
    type: Literal["image"]
    url: str
    width: int
    height: int
    alt: str | None
    caption: str | None


class CalloutBlock(BaseModel):
    """A note set apart from the text around it."""

    type: Literal["callout"]
    tone: Literal["info", "warning", "tip", "note"]
    text: str


class CodeBlock(BaseModel):
    type: Literal["code"]
    code: str


class VideoBlock(BaseModel):
    type: Literal["video"]
    youtube_id: str
    caption: str | None


Block = Annotated[
    TextBlock | ImageBlock | CalloutBlock | CodeBlock | VideoBlock,
    Field(discriminator="type"),
]


class Cover(BaseModel):
    """An article's picture, cut to 16:9."""

    # As wide as a phone's screen.
    large: str
    # Beside its title in a list.
    small: str


class ArticleSummary(BaseModel):
    slug: str
    title: str
    excerpt: str | None
    cover: Cover | None
    # How long it takes to read, at least 1.
    minutes: int
    has_video: bool


class Article(ArticleSummary):
    # The same article on the website, to open or to share.
    url: str
    body: list[Block]


class ArticleSection(BaseModel):
    """A category of articles, by the name it has in Sanity ("Guides")."""

    title: str
    articles: list[ArticleSummary]


class Question(BaseModel):
    id: str
    question: str
    answer: list[Block]


class Video(BaseModel):
    id: str
    youtube_id: str
    title: str
    description: str | None


class Help(BaseModel):
    # The latest first.
    videos: list[Video]
    sections: list[ArticleSection]
    questions: list[Question]
