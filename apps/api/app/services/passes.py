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

"""Passes: what the phone's own code sends in place of a sign-in.

Only the app's JavaScript holds the sign-in, and it isn't running when a push's
Confirm is pressed on an iPhone or when a file is shared from another app. Each
pass allows one thing, for one user, and nothing it allows shows them anything.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from typing import ClassVar, Self

from app.core.security import open_pass, seal_pass


@dataclass(frozen=True)
class _Pass:
    PURPOSE: ClassVar[bytes]
    GOOD_FOR: ClassVar[timedelta]

    def until(self) -> datetime:
        return datetime.now(UTC) + self.GOOD_FOR

    def seal(self) -> str:
        fields = {**asdict(self), "until": self.until().isoformat()}
        return seal_pass(json.dumps(fields), self.PURPOSE)

    @classmethod
    def read(cls, sealed: str) -> Self | None:
        """None when it isn't one of ours, or is too old."""
        content = open_pass(sealed, cls.PURPOSE)
        if content is None:
            return None
        fields = json.loads(content)
        if datetime.fromisoformat(fields.pop("until")) < datetime.now(UTC):
            return None
        return cls(**fields)


@dataclass(frozen=True)
class ConfirmPass(_Pass):
    """In a push: files that Transaction under the Category the push named. Once
    it's reviewed there is nothing left for the pass to do."""

    PURPOSE = b"push-confirm"
    GOOD_FOR = timedelta(days=7)

    user_id: str
    plan_id: str
    transaction_id: str
    category_id: str


@dataclass(frozen=True)
class UploadPass(_Pass):
    """Kept by the phone while its user is signed in: gives MoniMata a Receipt or
    Statement shared from another app. It lasts as long as a sign-in does, and
    the app gets a new one each time it opens."""

    PURPOSE = b"upload"
    GOOD_FOR = timedelta(days=90)

    user_id: str
