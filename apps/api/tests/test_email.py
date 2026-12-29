# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Sending email: what Resend is asked, and what the log says when it fails."""

from __future__ import annotations

import json

import httpx
import pytest

from app.core.config import settings
from app.services import email


class Resend:
    """Answers with `status`, or can't be reached when that's 0."""

    def __init__(self) -> None:
        self.status = 200
        self.asked: list[httpx.Request] = []

    def post(self, url: str, *, timeout: float, **request: object) -> httpx.Response:
        self.asked.append(httpx.Request("POST", url, **request))  # type: ignore[arg-type]
        if not self.status:
            raise httpx.ConnectTimeout("api.resend.com")
        refused = {"name": "validation_error", "message": "Can't send to ngozi@example.com"}
        return httpx.Response(self.status, json=refused, request=self.asked[-1])


@pytest.fixture
def resend(monkeypatch: pytest.MonkeyPatch) -> Resend:
    there = Resend()
    monkeypatch.setattr(httpx, "post", there.post)
    monkeypatch.setattr(settings, "RESEND_API_KEY", "re_test")
    return there


def _send() -> bool:
    return email.send_email("ngozi@example.com", "forwarding-setup", LINK='https://x/"><b>')


def test_the_template_goes_with_its_blanks_filled_in(resend: Resend) -> None:
    assert _send() is True
    [asked] = resend.asked
    assert asked.url == "https://api.resend.com/emails"
    assert asked.headers["Authorization"] == "Bearer re_test"
    assert json.loads(asked.content) == {
        "to": "ngozi@example.com",
        "template": {
            "id": "forwarding-setup",
            "variables": {"LINK": "https://x/&quot;&gt;&lt;b&gt;"},
        },
    }


@pytest.mark.parametrize(("status", "why"), [(422, "Resend said 422"), (0, "ConnectTimeout")])
def test_a_failure_is_logged_without_saying_who_it_was_for(
    resend: Resend, app_log: pytest.LogCaptureFixture, status: int, why: str
) -> None:
    resend.status = status
    assert _send() is False
    assert why in app_log.text
    assert "ngozi" not in app_log.text


def test_nothing_is_sent_without_a_key(resend: Resend, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "RESEND_API_KEY", "")
    assert _send() is False
    assert resend.asked == []
