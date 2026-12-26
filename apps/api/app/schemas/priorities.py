# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Top Priorities."""

from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel


class TopPriorities(BaseModel):
    category_ids: list[UUID]
