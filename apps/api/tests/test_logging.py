# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""No log or error report holds users' data: tracebacks without local variables,
database errors without the row, and Sentry without either or the request."""

from __future__ import annotations

import logging
import sys
from collections.abc import Iterator
from io import StringIO
from pathlib import Path
from typing import Any

import pytest
import sentry_sdk
from fastapi import Body, FastAPI
from fastapi.testclient import TestClient
from rich.console import Console
from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.core import logging_config
from app.core.config import settings
from app.core.database import make_engine
from app.core.deps import get_current_user
from app.core.logging_config import configure_logging
from app.core.sentry import init_sentry
from tests.conftest import _TEST_DB_URL

# Tracebacks print the source around the failure, so no line spells the value
# out; and it's one word, so none is wrapped in the middle of it.
SECRET = "SHOPRITE" + "4200017"


def _fail(narration: str) -> None:
    raise RuntimeError("could not file it")


def _file_transaction() -> None:
    held = {"narration": SECRET}
    _fail(held["narration"])


@pytest.fixture()
def logs(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[dict[str, Any]]:
    """What reaches each log: the console and the two files."""
    console = StringIO()
    monkeypatch.setattr(
        logging_config._RICH_HANDLER, "console", Console(file=console, width=200, no_color=True)
    )
    configure_logging(log_dir=str(tmp_path), log_level="INFO")
    yield {
        "console": console.getvalue,
        "app.log": (tmp_path / "app.log").read_text,
        "error.log": (tmp_path / "error.log").read_text,
    }
    configure_logging(log_dir=settings.LOG_DIR, log_level=settings.LOG_LEVEL)


@pytest.mark.parametrize("logger", ["app.services.nudge_engine", "celery", "uvicorn.error", "root"])
def test_a_logged_exception_shows_no_local_variables(logs: dict[str, Any], logger: str):
    try:
        _file_transaction()
    except RuntimeError:
        logging.getLogger(logger).exception("Filing failed")

    for name, read in logs.items():
        written = read()
        assert "could not file it" in written, name
        assert "_file_transaction" in written, name
        assert SECRET not in written, name


def test_an_unhandled_exception_shows_no_local_variables(capsys: pytest.CaptureFixture[str]):
    try:
        _file_transaction()
    except RuntimeError as exc:
        sys.excepthook(type(exc), exc, exc.__traceback__)

    written = capsys.readouterr().err
    assert "could not file it" in written
    assert SECRET not in written


def test_a_request_that_fails_shows_no_local_variables(
    client: TestClient, capsys: pytest.CaptureFixture[str]
):
    from app.main import app

    app.dependency_overrides[get_current_user] = _file_transaction
    assert client.get("/nudges").status_code == 500

    written = capsys.readouterr().err
    assert "could not file it" in written
    assert SECRET not in written


class _Outbox(Transport):
    """Keeps what Sentry would send."""

    def __init__(self) -> None:
        super().__init__()
        self.sent: list[str] = []

    def capture_envelope(self, envelope: Envelope) -> None:
        self.sent.append(envelope.serialize().decode())


@pytest.fixture()
def outbox() -> Iterator[_Outbox]:
    outbox = _Outbox()
    init_sentry("https://key@sentry.invalid/1", 1, transport=outbox)
    yield outbox
    sentry_sdk.get_global_scope().set_client(None)


def test_sentry_gets_neither_local_variables_nor_the_request_body(outbox: _Outbox):
    app = FastAPI()

    @app.post("/webhooks/bank-alerts")
    async def receive(alert: dict = Body()) -> None:
        _fail(alert["body"])

    with TestClient(app, raise_server_exceptions=False) as client:
        alert = {"body": SECRET}
        assert client.post("/webhooks/bank-alerts", json=alert).status_code == 500
    sentry_sdk.flush()

    written = "\n".join(outbox.sent)
    assert "could not file it" in written
    assert "/webhooks/bank-alerts" in written
    assert SECRET not in written


@pytest.mark.parametrize("rows", ["(:narration, NULL)", "(:narration, 1), (:narration, 1)"])
def test_a_database_error_quotes_no_values(rows: str):
    engine = make_engine(_TEST_DB_URL)
    with engine.connect() as conn:
        conn.execute(
            text("CREATE TEMP TABLE payments (narration text UNIQUE, amount int NOT NULL)")
        )
        with pytest.raises(IntegrityError) as caught:
            conn.execute(text(f"INSERT INTO payments VALUES {rows}"), {"narration": SECRET})
        conn.rollback()
    engine.dispose()

    error = caught.value
    for written in (str(error), str(error.orig)):
        assert "constraint" in written
        assert SECRET not in written
