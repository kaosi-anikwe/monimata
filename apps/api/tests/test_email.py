# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Sending email: what the log says when it goes wrong."""

from __future__ import annotations

import smtplib

import pytest

from app.core.config import settings
from app.services import email


def test_a_refused_recipient_is_not_named_in_the_log(
    monkeypatch: pytest.MonkeyPatch, app_log: pytest.LogCaptureFixture
) -> None:
    def refuse(*args: object, **kwargs: object) -> None:
        raise smtplib.SMTPRecipientsRefused({"ngozi@example.com": (550, b"No such user")})

    for name in ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM"):
        monkeypatch.setattr(settings, name, "x")
    monkeypatch.setattr(smtplib, "SMTP", refuse)
    monkeypatch.setattr(smtplib, "SMTP_SSL", refuse)

    assert email.send_email("ngozi@example.com", "Hello", "Hi") is False
    assert "SMTPRecipientsRefused" in app_log.text
    assert "ngozi" not in app_log.text
