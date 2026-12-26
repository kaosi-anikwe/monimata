# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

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
