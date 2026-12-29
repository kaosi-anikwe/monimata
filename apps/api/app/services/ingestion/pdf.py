# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Reading a bank's PDF quickly, a page at a time.

pdfplumber goes through the whole file even for one page, which takes seconds
for a statement of a few hundred pages, so these use PDFium.
"""

from __future__ import annotations

import io
import threading
from collections.abc import Iterator
from contextlib import closing
from dataclasses import dataclass

import pypdfium2 as pdfium

# PDFium can't be used by two threads at once.
_LOCK = threading.Lock()


@dataclass(frozen=True)
class Run:
    """Some text on one line of a page. ``y`` is its middle, from the top."""

    text: str
    x: float
    y: float


def _runs(page: pdfium.PdfPage) -> list[Run]:
    height = page.get_height()
    runs: list[Run] = []
    with closing(page.get_textpage()) as text:
        for i in range(text.count_rects()):
            left, bottom, right, top = text.get_rect(i)
            words = text.get_text_bounded(left, bottom, right, top).strip()
            if words:
                runs.append(Run(words, left, height - (top + bottom) / 2))
    return runs


def read_pages(
    content: bytes, *, first_only: bool = False, password: str = ""
) -> Iterator[list[Run]]:
    """Each page's text. Raises ``ValueError`` when the file can't be opened."""
    with _LOCK:
        try:
            pdf = pdfium.PdfDocument(content, password=password or None)
        except pdfium.PdfiumError as exc:
            raise ValueError("The PDF can't be opened") from exc
    try:
        for i in range(min(len(pdf), 1) if first_only else len(pdf)):
            with _LOCK, closing(pdf[i]) as page:
                runs = _runs(page)
            yield runs
    finally:
        with _LOCK:
            pdf.close()


def first_page(content: bytes, password: str = "") -> bytes:
    """A PDF of only the first page, unlocked. Raises ``ValueError`` when the
    file can't be opened."""
    with _LOCK:
        try:
            with (
                closing(pdfium.PdfDocument(content, password=password or None)) as pdf,
                closing(pdfium.PdfDocument.new()) as one,
            ):
                one.import_pages(pdf, [0])
                out = io.BytesIO()
                one.save(out)
                return out.getvalue()
        except pdfium.PdfiumError as exc:
            raise ValueError("The PDF can't be opened") from exc
