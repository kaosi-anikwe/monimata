# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The user's own AI key: calling each provider, and filing with it."""

from __future__ import annotations

import json
from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from celery.exceptions import Retry
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import decrypt_api_key, encrypt_api_key
from app.models.ai_key import AiKey, AiProvider
from app.models.nudge import Nudge
from app.models.plan import PlanMember, PlanRole
from app.models.transaction import Transaction
from app.services import ai_filing, llm
from app.services.categorization.merchants import clean_narration
from app.worker import tasks as worker
from tests.conftest import (
    TEST_PLAN_ID,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
    subscribe,
)

SECRET = "sk-the-users-own-key-1234567890"
PROVIDERS: list[AiProvider] = ["gemini", "openai", "anthropic"]


def _said(provider: str, text: str) -> dict[str, Any]:
    """A finished answer, as each provider sends one."""
    return {
        "gemini": {
            "status": "completed",
            "steps": [
                {"type": "thought", "summary": []},
                {"type": "model_output", "content": [{"type": "text", "text": text}]},
            ],
        },
        "openai": {
            "status": "completed",
            "output": [
                {"type": "reasoning", "summary": []},
                {"type": "message", "content": [{"type": "output_text", "text": text}]},
            ],
        },
        "anthropic": {
            "stop_reason": "end_turn",
            "content": [{"type": "text", "text": text}],
        },
    }[provider]


class Provider:
    """Stands in for every provider: answers each question with ``answers``, by
    the Description, and keeps what it was sent."""

    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []
        self.answers: dict[str, str] = {}
        self.fail: httpx.Response | Exception | None = None
        self.meanwhile: Any = None

    @property
    def questions(self) -> list[dict[str, Any]]:
        found = []
        for sent in self.sent:
            body = sent["json"]
            text = body.get("input") or body["messages"][0]["content"]
            found.append(json.loads(text))
        return found

    @property
    def asked(self) -> list[str]:
        return [t["description"] for q in self.questions for t in q["transactions"]]

    def post(self, url: str, **sent: Any) -> httpx.Response:
        self.sent.append({"url": url, **sent})
        if self.meanwhile:
            self.meanwhile()
        if isinstance(self.fail, Exception):
            raise self.fail
        if self.fail is not None:
            return self.fail
        provider = next(p for p in PROVIDERS if llm.APIS[p].url == url)
        answers = [
            {"number": t["number"], "category": self.answers.get(t["description"], "none")}
            for t in self.questions[-1]["transactions"]
        ]
        return httpx.Response(200, json=_said(provider, json.dumps({"answers": answers})))


@pytest.fixture()
def ai() -> Generator[Provider, None, None]:
    provider = Provider()
    with patch("app.services.llm.httpx.post", side_effect=provider.post):
        yield provider


def _key(db: Session, provider: str = "anthropic", **kw: Any) -> AiKey:
    key = AiKey(
        user_id=TEST_USER_ID,
        provider=provider,
        encrypted_key=encrypt_api_key(SECRET),
        filed=0,
        **kw,
    )
    db.add(key)
    db.commit()
    return key


@pytest.fixture()
def account(db: Session) -> str:
    make_user(db)
    return make_account(db)


@pytest.fixture()
def food(db: Session, account: str) -> str:
    return make_category(db, make_group(db), name="Chop money")


def _tx(db: Session, account: str, narration: str, **kw: Any) -> Transaction:
    kw.setdefault("source", "bank_alert")
    created_by = kw.pop("created_by", TEST_USER_ID)
    tx = db.get(Transaction, make_transaction(db, TEST_PLAN_ID, account, narration=narration, **kw))
    assert tx is not None
    tx.cleaned_narration = clean_narration(narration)
    tx.created_by = created_by
    db.commit()
    return tx


def _file(db: Session, *txs: Transaction) -> ai_filing.Outcome:
    ids = [str(tx.id) for tx in txs] or None
    return ai_filing.file_with_ai(db, TEST_USER_ID, TEST_PLAN_ID, ids)


# ── Calling a provider ───────────────────────────────────────────────────────


@pytest.mark.parametrize("provider", PROVIDERS)
class TestAsking:
    def _ask(self, provider: AiProvider) -> Any:
        return llm.ask(provider, SECRET, "Do this", "About that", {"type": "object"})

    def _fails(self, provider: AiProvider, response: httpx.Response | Exception) -> llm.AiError:
        with (
            patch("app.services.llm.httpx.post", side_effect=[response]),
            pytest.raises(llm.AiError) as caught,
        ):
            self._ask(provider)
        return caught.value

    def test_the_answer_is_read_from_its_text(self, provider: AiProvider):
        answer = httpx.Response(200, json=_said(provider, '{"ok": true}'))
        with patch("app.services.llm.httpx.post", return_value=answer) as post:
            assert self._ask(provider) == {"ok": True}
        sent = post.call_args.kwargs
        assert SECRET in "".join(sent["headers"].values())
        assert SECRET not in json.dumps(sent["json"])
        assert sent["json"]["model"] == llm.APIS[provider].model

    def test_nothing_is_stored_with_the_provider(self, provider: AiProvider):
        answer = httpx.Response(200, json=_said(provider, "{}"))
        with patch("app.services.llm.httpx.post", return_value=answer) as post:
            self._ask(provider)
        # Claude has no such setting: it stores nothing to begin with.
        if provider != "anthropic":
            assert post.call_args.kwargs["json"]["store"] is False

    @pytest.mark.parametrize(
        ("status", "trouble"),
        [(401, "refused"), (403, "refused"), (402, "no_credit"), (429, "limited")]
        + [(500, "down"), (503, "down"), (529, "down"), (404, "broken"), (400, "broken")],
    )
    def test_what_a_status_means(self, provider: AiProvider, status: int, trouble: str):
        assert self._fails(provider, httpx.Response(status, json={})).trouble == trouble

    def test_out_of_reach(self, provider: AiProvider):
        assert self._fails(provider, httpx.ConnectTimeout("slow")).trouble == "down"

    def test_an_answer_that_cannot_be_read(self, provider: AiProvider):
        for body in (_said(provider, "Sorry, no"), {}, [], {"status": "incomplete"}):
            assert self._fails(provider, httpx.Response(200, json=body)).trouble == "broken"
        assert self._fails(provider, httpx.Response(200, text="<html>")).trouble == "broken"

    def test_the_key_is_in_no_error_or_log(
        self, provider: AiProvider, app_log: pytest.LogCaptureFixture
    ):
        repeats_it = {"error": {"message": f"Bad key {SECRET}", "code": "bad_request"}}
        error = self._fails(provider, httpx.Response(400, json=repeats_it))
        assert "bad_request" in str(error)
        assert SECRET not in str(error) + app_log.text
        assert error.__context__ is None or error.__suppress_context__


class TestProvidersOwnErrors:
    """What each really sends, where the status alone says something else."""

    @pytest.mark.parametrize(
        ("provider", "status", "body", "trouble"),
        [
            (
                "gemini",
                400,
                [
                    {
                        "error": {
                            "code": 400,
                            "status": "INVALID_ARGUMENT",
                            "details": [{"reason": "API_KEY_INVALID"}, {"locale": "en-US"}],
                        }
                    }
                ],
                "refused",
            ),
            (
                "openai",
                429,
                {"error": {"type": "insufficient_quota", "code": "credit_balance_exhausted"}},
                "no_credit",
            ),
            ("openai", 429, {"error": {"code": "rate_limit_exceeded"}}, "limited"),
            (
                "anthropic",
                400,
                {
                    "error": {
                        "type": "invalid_request_error",
                        "message": "Your credit balance is too low to access the API.",
                    }
                },
                "no_credit",
            ),
        ],
    )
    def test_it_is_told_apart(self, provider: AiProvider, status: int, body: Any, trouble: str):
        response = httpx.Response(status, json=body)
        with (
            patch("app.services.llm.httpx.post", return_value=response),
            pytest.raises(llm.AiError) as caught,
        ):
            llm.ask(provider, SECRET, "", "", {})
        assert caught.value.trouble == trouble


# ── Filing ───────────────────────────────────────────────────────────────────


class TestFiling:
    def test_an_answer_is_a_prediction(self, db: Session, ai: Provider, account: str, food: str):
        _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS KITCHEN")
        ai.answers = {tx.cleaned_narration or "": "chop money"}
        assert _file(db, tx).filed == [tx]
        assert (tx.category_id, tx.categorization_source) == (food, "llm")
        assert tx.predicted and tx.to_review

    def test_it_sends_only_descriptions_and_category_names(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS REF:71625372/0123456789", amount=-7_654_000)
        tx.memo = "for the party"
        db.commit()
        _file(db, tx)
        assert ai.questions == [
            {
                "categories": ["Chop money"],
                "transactions": [{"number": 1, "description": "mama cass"}],
            }
        ]
        everything = json.dumps(ai.sent[0]["json"])
        for private in ("7654", "0123456789", "71625372", "party", "Test Bank", str(tx.id)):
            assert private not in everything

    @pytest.mark.parametrize(
        ("narration", "sent"),
        [
            ("POS PURCHASE 5399********1234 SHOPRITE LEKKI", ["shoprite lekki"]),
            ("Transfer to 012****789 ADA OBI", ["ada obi"]),
            ("TRF/AB12345X/9MOBILE DATA", ["trf 9mobile data"]),
            ("0123456789", []),
        ],
    )
    def test_no_piece_of_a_number_is_sent(
        self,
        db: Session,
        ai: Provider,
        account: str,
        food: str,
        narration: str,
        sent: list[str],
    ):
        _key(db)
        _file(db, _tx(db, account, narration))
        assert ai.asked == sent

    def test_none_or_a_made_up_category_leaves_it(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db)
        a, b = _tx(db, account, "TRF TO ADA OBI"), _tx(db, account, "TRF TO OLUWASEUN")
        ai.answers = {"oluwaseun": "Transport"}
        assert _file(db, a, b).filed == []
        assert (a.category_id, b.category_id) == (None, None)

    def test_the_same_description_is_asked_about_once(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db)
        txs = [_tx(db, account, "TRF TO MAMA CASS", amount=-n) for n in (1_000, 2_000)]
        ai.answers = {"mama cass": "Chop money"}
        assert len(_file(db, *txs).filed) == 2
        assert ai.asked == ["mama cass"]

    def test_many_go_in_batches(self, db: Session, ai: Provider, account: str, food: str):
        _key(db)
        for letter in "abcde":
            _tx(db, account, f"TRF TO SHOP {letter * 4}")
        with patch.object(ai_filing, "BATCH", 2):
            _file(db)
        assert [len(q["transactions"]) for q in ai.questions] == [2, 2, 1]

    def test_what_is_not_the_banks_word_is_never_sent(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        """What the user typed, money in, what someone else in the Plan
        brought, and what they've already reviewed."""
        make_user(db, TEST_USER_ID_2)
        db.add(PlanMember(plan_id=TEST_PLAN_ID, user_id=TEST_USER_ID_2, role=PlanRole.member))
        _key(db)
        _tx(db, account, "Typed by hand", source="manual")
        _tx(db, account, "Money in", tx_type="credit", amount=5_000)
        _tx(db, account, "From someone else", created_by=TEST_USER_ID_2)
        _tx(db, account, "Has a category", category_id=food)
        _tx(db, account, "Reviewed").confirmed_at = datetime.now(UTC)
        db.commit()
        _file(db)
        assert ai.sent == []

    def test_history_is_asked_about_too(self, db: Session, ai: Provider, account: str, food: str):
        _key(db)
        later = make_account(db, start_date=clock.today())
        past = clock.now() - timedelta(days=9)
        tx = _tx(db, later, "Mama Put Yaba", date=past, source="statement")
        ai.answers = {tx.cleaned_narration or "": "chop money"}
        _file(db)
        assert tx.category_id == food

    def test_what_may_be_a_transfer_is_for_review_to_ask(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db)
        _tx(db, account, "TRF TO OPAY", amount=-9_000)
        _tx(db, make_account(db), "TRF FROM GTB", amount=9_000, tx_type="credit")
        _file(db)
        assert ai.sent == []

    def test_what_the_user_chose_meanwhile_stays(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db)
        theirs = make_category(db, make_group(db), name="Gifts")
        tx = _tx(db, account, "TRF TO MAMA CASS")
        ai.answers = {"mama cass": "Chop money"}

        def they_choose() -> None:
            tx.category_id = theirs
            tx.confirmed_at = datetime.now(UTC)
            db.commit()

        ai.meanwhile = they_choose
        assert _file(db, tx).filed == []
        assert tx.category_id == theirs

    def test_it_counts_what_it_filed_this_month(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        key = _key(db)
        ai.answers = {"mama cass": "Chop money"}
        for _ in range(2):
            _file(db, _tx(db, account, "TRF TO MAMA CASS"))
        assert key.filed_this_month == 2
        key.filed_month = date(2026, 1, 1)
        assert key.filed_this_month == 0

    def test_without_a_key_nothing_is_asked(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _file(db, _tx(db, account, "TRF TO MAMA CASS"))
        assert ai.sent == []


class TestAKeyThatStops:
    def _updates(self, db: Session) -> list[Nudge]:
        return db.query(Nudge).filter(Nudge.trigger_type == "ai_credential_invalid").all()

    def test_a_refused_key_is_not_used_again(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        key = _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS")
        ai.fail = httpx.Response(401, json={})
        for _ in range(2):
            _file(db, tx)
        assert key.problem == "refused"
        assert len(ai.sent) == 1
        (update,) = self._updates(db)
        assert update.title == "Your AI key stopped working"
        assert "Claude" in update.message
        assert update.context["screen"] == "ai_settings"

    def test_without_credit_it_tries_with_each_and_says_so_once(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        key = _key(db, "openai")
        tx = _tx(db, account, "TRF TO MAMA CASS")
        ai.fail = httpx.Response(429, json={"error": {"type": "insufficient_quota"}})
        for _ in range(2):
            assert not _file(db, tx).recovered
        assert key.problem == "no_credit"
        assert len(ai.sent) == 2
        (update,) = self._updates(db)
        assert update.title == "Your AI account is out of credit"

        ai.fail = None
        assert _file(db, tx).recovered
        assert key.problem is None

    @pytest.mark.parametrize("fail", [httpx.Response(429, json={}), httpx.ReadTimeout("slow")])
    def test_a_busy_provider_is_asked_again(
        self, db: Session, ai: Provider, account: str, food: str, fail: Any
    ):
        key = _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS")
        ai.fail = fail
        assert _file(db, tx).again == [tx.id]
        assert key.problem is None
        assert self._updates(db) == []

    def test_a_key_replaced_meanwhile_is_not_blamed(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        key = _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS")

        def they_replace_it() -> None:
            key.encrypted_key = encrypt_api_key("another")
            db.commit()

        ai.meanwhile = they_replace_it
        ai.fail = httpx.Response(401, json={})
        _file(db, tx)
        assert key.problem is None
        assert self._updates(db) == []


class TestTask:
    def _run(self, db: Session, *args: Any, retries: int = 0, **kw: Any) -> None:
        worker.file_with_ai.push_request(retries=retries)
        try:
            with (
                patch.object(worker, "SessionLocal", return_value=db),
                patch.object(db, "close"),
            ):
                worker.file_with_ai.run(*args, **kw)
        finally:
            worker.file_with_ai.pop_request()

    def test_a_busy_provider_is_tried_again_for_what_is_left(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS")
        ai.fail = httpx.Response(503, json={})
        with (
            patch.object(worker.file_with_ai, "retry", return_value=Retry()) as retry,
            patch("app.services.transaction_push.tell") as tell,
            pytest.raises(Retry),
        ):
            self._run(db, TEST_USER_ID, TEST_PLAN_ID, [tx.id], push_to=TEST_USER_ID)
        # The push has gone, so the next try doesn't send another.
        tell.assert_called_once()
        assert retry.call_args.kwargs == {
            "args": (TEST_USER_ID, TEST_PLAN_ID, [tx.id]),
            "kwargs": {},
            "countdown": 60,
        }

    def test_it_gives_up_quietly(self, db: Session, ai: Provider, account: str, food: str):
        _key(db)
        tx = _tx(db, account, "TRF TO MAMA CASS")
        ai.fail = httpx.Response(503, json={})
        self._run(db, TEST_USER_ID, TEST_PLAN_ID, [tx.id], retries=3)
        assert db.query(Nudge).count() == 0

    def test_credit_again_means_what_waited_is_asked_about(
        self, db: Session, ai: Provider, account: str, food: str
    ):
        _key(db, problem="no_credit")
        tx = _tx(db, account, "TRF TO MAMA CASS")
        with patch.object(ai_filing, "file_waiting") as sweep:
            self._run(db, TEST_USER_ID, TEST_PLAN_ID, [tx.id])
        sweep.assert_called_once_with(db, TEST_USER_ID)


# ── Routes ───────────────────────────────────────────────────────────────────


@pytest.fixture()
def sweep() -> Generator[MagicMock, None, None]:
    with patch.object(ai_filing, "file_waiting") as mock:
        yield mock


class TestRoutes:
    def _put(self, client: TestClient, key: str = SECRET, provider: str = "gemini") -> Any:
        return client.put("/ai/key", json={"provider": provider, "key": key})

    def test_no_key(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get("/ai").json() == {"key": None}

    def test_a_key_is_checked_kept_and_put_to_work(
        self, client: TestClient, db: Session, ai: Provider, sweep: MagicMock
    ):
        make_user(db)
        response = self._put(client, f"  {SECRET}\n")
        assert response.status_code == 200
        assert response.json()["provider"] == "gemini"
        assert ai.asked == ["shoprite lekki"]
        sweep.assert_called_once_with(db, TEST_USER_ID)

        stored = db.get(AiKey, TEST_USER_ID)
        assert stored is not None and SECRET not in stored.encrypted_key
        assert decrypt_api_key(stored.encrypted_key) == SECRET
        shown = client.get("/ai")
        assert shown.json()["key"] == response.json()
        assert SECRET not in shown.text and stored.encrypted_key not in shown.text

    def test_another_key_replaces_it(
        self, client: TestClient, db: Session, ai: Provider, sweep: MagicMock
    ):
        make_user(db)
        _key(db, problem="refused").count(4)
        db.commit()
        body = self._put(client, provider="openai").json()
        assert (body["provider"], body["problem"], body["filed_this_month"]) == ("openai", None, 4)
        assert db.query(AiKey).count() == 1

    @pytest.mark.parametrize(
        ("fail", "status", "words"),
        [
            (httpx.Response(401, json={}), 422, "Gemini didn't accept this key"),
            (httpx.Response(402, json={}), 422, "has no credit"),
            (httpx.Response(500, json={}), 503, "couldn't check your key with Gemini"),
            (httpx.ConnectError("no"), 503, "couldn't check your key with Gemini"),
            (httpx.Response(404, json={}), 503, "couldn't check your key with Gemini"),
        ],
    )
    def test_one_that_does_not_work_changes_nothing(
        self,
        client: TestClient,
        db: Session,
        ai: Provider,
        sweep: MagicMock,
        fail: Any,
        status: int,
        words: str,
    ):
        make_user(db)
        _key(db)
        ai.fail = fail
        response = self._put(client)
        assert response.status_code == status
        assert words in response.json()["detail"]
        assert client.get("/ai").json()["key"]["provider"] == "anthropic"
        sweep.assert_not_called()

    def test_one_that_has_asked_too_often_today_still_works(
        self, client: TestClient, db: Session, ai: Provider, sweep: MagicMock
    ):
        make_user(db)
        ai.fail = httpx.Response(429, json={})
        assert self._put(client).status_code == 200

    @pytest.mark.parametrize("key", ["", "   ", "two words", "clé-1234567890", "a\nb"])
    def test_what_cannot_be_a_key_is_not_sent(
        self, client: TestClient, db: Session, ai: Provider, key: str
    ):
        make_user(db)
        assert self._put(client, key).status_code == 422
        assert ai.sent == []

    def test_removing_it(self, client: TestClient, db: Session):
        make_user(db)
        _key(db)
        for _ in range(2):
            assert client.delete("/ai/key").status_code == 204
        assert client.get("/ai").json() == {"key": None}


class TestWhatWaits:
    def test_each_plan_with_something_waiting_is_looked_at(
        self, db: Session, account: str, food: str
    ):
        _tx(db, account, "TRF TO MAMA CASS")
        _tx(db, account, "TRF TO ADA OBI")
        with patch.dict("sys.modules", {"app.worker.tasks": MagicMock()}) as modules:
            ai_filing.file_waiting(db, TEST_USER_ID)
            modules["app.worker.tasks"].file_with_ai.delay.assert_called_once_with(
                TEST_USER_ID, TEST_PLAN_ID
            )

    def test_a_locked_plan_isnt(self, db: Session, account: str, food: str):
        _tx(db, account, "TRF TO MAMA CASS")
        subscribe(db, TEST_USER_ID, days=-1)
        with patch.dict("sys.modules", {"app.worker.tasks": MagicMock()}) as modules:
            ai_filing.file_waiting(db, TEST_USER_ID)
            modules["app.worker.tasks"].file_with_ai.delay.assert_not_called()
