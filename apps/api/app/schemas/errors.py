# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The body of an error the API returns on purpose (FastAPI's HTTPException)."""

from pydantic import BaseModel


class ErrorDetail(BaseModel):
    detail: str
