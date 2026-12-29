# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Anonymous counts: what the app can send, and what reaches Umami."""

from __future__ import annotations

import json
from collections.abc import Iterator
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.routers import counts
from app.schemas.counts import OnboardingPoint
from app.services import umami
from app.services.plan_templates import Goal, HeardFrom

URL = "/counts/onboarding"


@pytest.fixture()
def post(monkeypatch: pytest.MonkeyPatch) -> Iterator[MagicMock]:
    monkeypatch.setattr(settings, "UMAMI_URL", "https://umami.test")
    monkeypatch.setattr(settings, "UMAMI_WEBSITE_ID", "site")
    with patch("app.services.umami.httpx.post") as sent:
        sent.return_value = httpx.Response(
            200, json={"errors": 0}, request=httpx.Request("POST", "https://umami.test")
        )
        yield sent


def _names(post: MagicMock) -> list[str]:
    return [event["payload"]["name"] for event in post.call_args.kwargs["json"]]


def test_a_question_reached(unauth_client: TestClient, post: MagicMock):
    assert unauth_client.post(URL, json={"reached": "first_name"}).status_code == 204
    assert post.call_args.args == ("https://umami.test/api/batch",)
    assert _names(post) == ["Question 1: name"]


@pytest.mark.parametrize(
    ("reached", "name"),
    [
        ("create_account", "Reached: create account"),
        ("paywall", "Reached: paywall"),
        ("ready", "Reached: plan ready"),
    ],
)
def test_a_step_after_the_questions(
    unauth_client: TestClient, post: MagicMock, reached: str, name: str
):
    assert unauth_client.post(URL, json={"reached": reached}).status_code == 204
    assert _names(post) == [name]


def test_the_answers_we_count(unauth_client: TestClient, post: MagicMock):
    unauth_client.post(URL, json={"reached": "goals", "heard_from": "tiktok"})
    assert _names(post) == ["Question 3: goals", "Heard from: TikTok"]
    goals = ["pay_off_debt", "less_money_stress", "pay_off_debt"]
    unauth_client.post(URL, json={"reached": "household", "goals": goals})
    assert _names(post) == [
        "Question 4: household",
        "Goal: pay off debt",
        "Goal: stop stressing about money",
    ]


def test_umami_learns_nothing_about_the_phone(client: TestClient, post: MagicMock):
    headers = {"User-Agent": "Pixel 9", "X-Forwarded-For": "102.89.1.2"}
    client.post(URL, json={"reached": "fun"}, headers=headers)
    [event] = post.call_args.kwargs["json"]
    assert event["payload"] == {
        "website": "site",
        "hostname": "app",
        "url": "/",
        "name": "Question 7: fun",
    }
    assert post.call_args.kwargs["headers"] == {"User-Agent": "Mozilla/5.0 (compatible; MoniMata)"}
    assert "102.89" not in json.dumps(post.call_args.kwargs, default=str)


@pytest.mark.parametrize(
    "body",
    [{}, {"reached": "Ada Obi"}, {"reached": "goals", "heard_from": "Ada"}, {"goals": ["x"]}],
)
def test_nothing_else_gets_in(unauth_client: TestClient, post: MagicMock, body: dict):
    assert unauth_client.post(URL, json=body).status_code == 422
    post.assert_not_called()


def test_debts_and_household_are_left_out(unauth_client: TestClient, post: MagicMock):
    body = {"reached": "finished", "debts": ["car_loan"], "household": ["children"]}
    assert unauth_client.post(URL, json=body).status_code == 204
    assert _names(post) == ["Questions finished"]


def test_without_an_id_nothing_is_counted(
    unauth_client: TestClient, post: MagicMock, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(settings, "UMAMI_WEBSITE_ID", "")
    assert unauth_client.post(URL, json={"reached": "fun"}).status_code == 204
    post.assert_not_called()


def test_umami_being_down_changes_nothing(unauth_client: TestClient, post: MagicMock):
    post.side_effect = httpx.ConnectError("down")
    assert unauth_client.post(URL, json={"reached": "fun"}).status_code == 204


def test_everything_has_a_name_umami_takes():
    assert set(counts.REACHED) == set(OnboardingPoint)
    assert set(counts.HEARD_FROM) == set(HeardFrom)
    assert set(counts.GOALS) == set(Goal)
    names = [*counts.REACHED.values(), *counts.HEARD_FROM.values(), *counts.GOALS.values()]
    assert len(set(names)) == len(names)
    assert max(map(len, names)) <= umami.NAME_MAX
