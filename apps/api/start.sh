#!/bin/bash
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
#
# API entrypoint: runs Alembic migrations then starts uvicorn.
# Used as the default CMD in the Dockerfile.
# The Celery worker+beat service overrides CMD directly — it does NOT use this script.
#
# Local development (docker-compose.yml) sets:
#   DB_CREATE_TABLES=true  Create missing tables from the models instead of
#                          migrating: migration files are not in this repo.
#   UVICORN_RELOAD=true    One process that restarts when app/ changes.

set -e

if [ "${DB_CREATE_TABLES:-false}" = "true" ]; then
    echo "==> Creating missing tables from the models…"
    uv run python -m scripts.create_tables
else
    echo "==> Running database migrations…"
    uv run alembic upgrade head
fi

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
