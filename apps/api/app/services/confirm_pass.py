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

"""What lets a push's Confirm button work on an iPhone with the app closed.

iOS may pause the app again before its JavaScript, which holds the sign-in, has
started and sent the answer. So the push carries a pass, which the phone's own
code sends back at once. It allows one thing: filing that Transaction under the
Category the push named, for that user. Once the Transaction is reviewed there
is nothing left for it to do.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta

from app.core.security import open_confirm_pass, seal_confirm_pass

GOOD_FOR = timedelta(days=7)


@dataclass(frozen=True)
class ConfirmPass:
    user_id: str
    plan_id: str
    transaction_id: str
    category_id: str

    def seal(self) -> str:
        until = datetime.now(UTC) + GOOD_FOR
        return seal_confirm_pass(json.dumps({**asdict(self), "until": until.isoformat()}))

    @classmethod
    def read(cls, sealed: str) -> ConfirmPass | None:
        """None when it isn't one of ours, or is too old."""
        content = open_confirm_pass(sealed)
        if content is None:
            return None
        fields = json.loads(content)
        if datetime.fromisoformat(fields.pop("until")) < datetime.now(UTC):
            return None
        return cls(**fields)
