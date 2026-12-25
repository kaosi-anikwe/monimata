# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, SecretStr

from app.models.ai_key import AiKeyProblem, AiProvider


class AiKeyWrite(BaseModel):
    provider: AiProvider
    key: SecretStr


class AiKeyResponse(BaseModel):
    """The user's key, without the key itself: that never leaves the server."""

    provider: AiProvider
    problem: AiKeyProblem | None
    added_at: datetime
    filed_this_month: int

    model_config = {"from_attributes": True}


class AiResponse(BaseModel):
    key: AiKeyResponse | None
