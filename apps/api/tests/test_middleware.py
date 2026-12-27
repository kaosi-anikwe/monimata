# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Which versions of the app the API turns away."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.min_version import MinAppVersionMiddleware


def ask(minimum: str, version: str | None, path: str = "/anything"):
    app = FastAPI()
    app.add_middleware(MinAppVersionMiddleware, min_version=minimum)

    @app.get("/{path:path}")
    def answer() -> dict[str, bool]:
        return {"ok": True}

    headers = {} if version is None else {"X-App-Version": version}
    return TestClient(app).get(path, headers=headers)


@pytest.mark.parametrize("path", ["/plans", "/streak", "/devices", "/alerts/reports", "/new"])
def test_an_old_version_is_turned_away_everywhere(path: str):
    answer = ask("0.10.0", "0.9.0", path)
    assert answer.status_code == 426
    assert answer.json() == {"detail": "App update required", "min_version": "0.10.0"}


@pytest.mark.parametrize("version", ["0.10.0", "0.10.1", "1.0.0"])
def test_the_minimum_and_later_go_through(version: str):
    assert ask("0.10.0", version).status_code == 200


@pytest.mark.parametrize("version", [None, "", "not a version"])
def test_what_does_not_say_a_version_goes_through(version: str | None):
    """Webhooks, the auth hub, and the app's native code don't send one."""
    assert ask("0.10.0", version).status_code == 200


@pytest.mark.parametrize("minimum", ["", "0.0.0", "not a version"])
def test_without_a_minimum_every_version_goes_through(minimum: str):
    assert ask(minimum, "0.1.0").status_code == 200
