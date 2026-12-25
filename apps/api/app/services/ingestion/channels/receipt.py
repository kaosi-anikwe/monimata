# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published
# by the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

"""Reading a receipt: an image or PDF of one payment, made by a bank's app.

``read_receipt(content)`` asks each bank's parser in turn whether it's theirs.
Nothing about the user is known here; ``app.services.receipts`` finds the
account it belongs to.
"""

from __future__ import annotations

import io
import logging
from functools import cached_property

import pytesseract
from PIL import Image, ImageOps

from app.services.ingestion.base import ParsedReceipt
from app.services.ingestion.registry import iter_receipt_parsers

logger = logging.getLogger(__name__)

# Banks' receipts are phone screens. A larger picture reads no better, only
# slower, and one that isn't a receipt could take half a minute.
_LARGEST = (1200, 3000)
_MOST_PIXELS = 60_000_000
_OCR_SECONDS = 10
# A receipt is one page; some banks print their terms on a second.
_PDF_PAGES = 2


class ReceiptFile:
    """A receipt's content, with its text read only once."""

    def __init__(self, content: bytes) -> None:
        self.content = content
        self.is_pdf = content[:4] == b"%PDF"

    @cached_property
    def text(self) -> str:
        if self.is_pdf:
            import pdfplumber

            with pdfplumber.open(io.BytesIO(self.content)) as pdf:
                return "\n".join(page.extract_text() or "" for page in pdf.pages[:_PDF_PAGES])
        return self.ocr(self.image)

    @cached_property
    def image(self) -> Image.Image:
        """The picture, upright and no larger than it needs to be."""
        picture = Image.open(io.BytesIO(self.content))
        if picture.width * picture.height > _MOST_PIXELS:
            raise ValueError("The picture is too large to read")
        upright = ImageOps.exif_transpose(picture).convert("RGB")
        upright.thumbnail(_LARGEST, Image.Resampling.LANCZOS)
        return upright

    def ocr(self, picture: Image.Image, scale: int = 2, psm: int = 6) -> str:
        """The text in a picture. Tesseract reads small print better enlarged."""
        grey = picture.convert("L")
        grey = grey.resize((grey.width * scale, grey.height * scale), Image.Resampling.LANCZOS)
        return pytesseract.image_to_string(
            grey, config=f"--oem 3 --psm {psm}", timeout=_OCR_SECONDS
        )


def read_receipt(content: bytes) -> ParsedReceipt | None:
    """What the receipt says, or ``None`` when no bank's parser can read it."""
    receipt = ReceiptFile(content)
    try:
        for _, parser in iter_receipt_parsers():
            parsed = parser.read(receipt)
            if parsed is not None:
                return parsed
    except Exception as exc:
        # The error's message can quote the receipt.
        logger.warning("read_receipt: %s", type(exc).__name__)
    return None
