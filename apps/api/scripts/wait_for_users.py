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

"""Wait for the auth hub to create the ``users`` table.

The API shares its database with the auth hub, which owns ``users``; the
API's first migration has foreign keys to it. start.sh runs this before
``alembic upgrade head``, so the API can start alongside the hub.

Usage:
    python -m scripts.wait_for_users
"""

from __future__ import annotations

import sys
import time

from sqlalchemy import inspect

from app.core.database import engine

WAIT_SECONDS = 120


def main() -> None:
    deadline = time.monotonic() + WAIT_SECONDS
    while not inspect(engine).has_table("users"):
        if time.monotonic() > deadline:
            sys.exit(
                f"wait_for_users: no users table after {WAIT_SECONDS}s. "
                "Start the auth hub first: it creates the users table."
            )
        print("wait_for_users: waiting for the auth hub to create the users table…")
        time.sleep(3)


if __name__ == "__main__":
    main()
