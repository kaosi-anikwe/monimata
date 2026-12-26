#!/bin/bash
# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

# API entrypoint: runs Alembic migrations then starts uvicorn.
# Used as the default CMD in the Dockerfile.
# The Celery worker+beat service overrides CMD directly — it does NOT use this script.
#
# Local development (docker-compose.yml) sets:
#   UVICORN_RELOAD=true    One process that restarts when app/ changes.

set -e

# The auth hub creates the users table the API's tables refer to.
uv run python -m scripts.wait_for_users
echo "==> Running database migrations…"
uv run alembic upgrade head
# Does nothing unless the merchant list, or how a Description is read, changed.
uv run python -m scripts.refresh_merchants

echo "==> Starting API server…"
if [ "${UVICORN_RELOAD:-false}" = "true" ]; then
    exec uv run uvicorn app.main:app \
        --host 0.0.0.0 \
        --port 8000 \
        --reload \
        --reload-dir app \
        --log-level info
fi

# 1 worker keeps RAM usage low on a constrained VPS.
# Increase to 2–3 if more headroom is available (formula: 2 × CPU + 1).
exec uv run uvicorn app.main:app \
    --host 0.0.0.0 \
    --port 8000 \
    --workers 2 \
    --log-level info
