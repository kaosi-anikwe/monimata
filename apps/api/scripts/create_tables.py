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

"""Create any missing tables straight from the SQLAlchemy models.

For a local database only (docker-compose.yml sets DB_CREATE_TABLES=true):
migration files are not part of this repository. Existing tables are left
untouched, so it is safe to run on every start.

The API shares its database with the auth hub, which owns the ``users`` table
and adds the sign-in columns the API's model leaves out. The hub must create
its tables first, so this waits for ``users`` before creating anything.

Usage:
    python -m scripts.create_tables
"""

from __future__ import annotations

import sys
import time

from sqlalchemy import inspect, text

import app.models  # noqa: F401  (registers every model on Base.metadata)
from app.core.database import Base, engine

WAIT_SECONDS = 120


def _wait_for_users_table() -> None:
    deadline = time.monotonic() + WAIT_SECONDS
    while not inspect(engine).has_table("users"):
        if time.monotonic() > deadline:
            sys.exit(
                "create_tables: no users table after "
                f"{WAIT_SECONDS}s. Start the auth hub first: it creates the users table."
            )
        print("create_tables: waiting for the auth hub to create the users table…")
        time.sleep(3)


def main() -> None:
    _wait_for_users_table()
    with engine.begin() as conn:
        # user_category_rules.embedding is a pgvector column.
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.create_all(engine)
    print(f"create_tables: ensured {len(Base.metadata.tables)} tables")


if __name__ == "__main__":
    main()
