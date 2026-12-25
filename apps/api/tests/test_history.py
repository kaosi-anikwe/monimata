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

"""Sorting history: what's asked about it, what an answer changes, and the old
Transfers MoniMata pairs by itself."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.streak_day import StreakDay
from app.models.transaction import Transaction, unsorted
from app.services import review
from app.services.budget_engine import Ledger
from app.services.transfers import pair_history
from tests.conftest import PLAN_URL, TEST_PLAN_ID, make_account
from tests.test_review import NOON, Plan

START = NOON.date()
PAST = NOON - timedelta(days=40)


class History(Plan):
    """The same Plan, with accounts that started on ``START``."""

    def __init__(self, client: TestClient, db: Session) -> None:
        super().__init__(client, db)
        for account in db.query(BankAccount):
            account.starts_at = clock.day_start(START)
        db.commit()

    def past(self, narration: str, amount: int = -5000, **kw: Any) -> str:
        return self.alert(narration, amount, **{"at": PAST, "source": "statement", **kw})

    def to_sort(self) -> dict[str, Any]:
        resp = self.client.get(f"{PLAN_URL}/review/history")
        assert resp.status_code == 200, resp.text
        return resp.json()

    def names(self) -> list[str]:
        return [g["name"] for g in self.to_sort()["groups"]]

    def left(self) -> int:
        return self.client.get(f"{PLAN_URL}/review/history/count").json()["count"]

    def ready(self) -> int:
        self.db.expire_all()
        return Ledger.load(self.db, TEST_PLAN_ID).ready_to_assign(clock.month_of(NOON))

    def pair(self) -> int:
        pairs = pair_history(self.db, TEST_PLAN_ID)
        self.db.commit()
        return pairs


@pytest.fixture()
def plan(client: TestClient, db: Session) -> History:
    return History(client, db)


class TestReading:
    def test_the_most_spent_comes_first_and_one_is_enough(self, plan: History):
        for _ in range(3):
            plan.past("TRF TO ADA OBI", -1000)
        plan.past("TRF TO BAYO COLE", -90_000)
        found = plan.to_sort()
        assert [(g["name"], g["total"]) for g in found["groups"]] == [
            ("Bayo Cole", 90_000),
            ("Ada Obi", 3000),
        ]
        assert found["count"] == plan.left() == 4
        assert found["cards"] == []

    def test_only_what_has_no_place_is_asked_about(self, plan: History):
        plan.past("BOLT RIDE")  # its kind is known
        plan.past("TRF FROM ADA OBI", 7000)  # Income
        plan.past("TRF TO ADA OBI", at=NOON)  # Review's
        assert plan.to_sort()["groups"] == []
        assert (plan.left(), plan.waits()) == (0, 1)

    def test_what_is_left_is_the_same_in_sql_and_python(self, plan: History):
        plan.past("TRF TO ADA OBI")
        plan.past("BOLT RIDE")
        plan.past("TRF FROM ADA OBI", 7000)
        plan.past("TRF TO ADA OBI", at=NOON)
        twin = plan.tx(plan.past("TRF FROM BAYO COLE", 800))
        twin.possible_duplicate_of = plan.past("TRF FROM BAYO COLE", 800)
        plan.db.commit()
        sql = {t.id for t in plan.db.query(Transaction).join(BankAccount).filter(unsorted())}
        assert sql == {t.id for t in plan.db.query(Transaction) if t.unsorted}
        assert len(sql) == 2

    def test_only_so_many_merchants_are_read_at_once(
        self, plan: History, monkeypatch: pytest.MonkeyPatch
    ):
        monkeypatch.setattr(review, "MERCHANTS", 2)
        for n, name in enumerate(["ADA OBI", "BAYO COLE", "CHIDI EZE"], 1):
            plan.past(f"TRF TO {name}", -1000 * n)
        assert plan.names() == ["Chidi Eze", "Bayo Cole"]
        assert plan.left() == 3

    def test_cash_withdrawn_was_spent(self, plan: History):
        """The cash account may not go back that far."""
        cash = plan.db.get(BankAccount, make_account(plan.db, account_number="3333333333"))
        assert cash is not None
        cash.account_type = "CASH"
        plan.db.commit()
        plan.past("ATM CASH WITHDRAWAL IKEJA")
        found = plan.to_sort()
        assert (len(found["groups"]), found["cards"]) == (1, [])


class TestAnswers:
    def test_an_answer_teaches_the_rule_and_leaves_the_plan_alone(self, plan: History):
        old = [plan.past("TRF TO ADA OBI") for _ in range(2)]
        waiting = plan.alert("TRF TO ADA OBI")
        before = plan.ready()
        done = plan.file(*old, to=plan.family)
        assert (done["changed"], done["streak"]) == (2, None)
        assert plan.db.query(StreakDay).count() == 0
        assert plan.left() == 0
        # What waits in Review isn't filed for them, but the next one is.
        assert plan.tx(waiting).category_id is None
        assert plan.ready() == before
        assert plan.tx(plan.alert("TRF TO ADA OBI")).category_id == plan.family

    def test_those_the_user_left_out_stay(self, plan: History):
        first, left_out = plan.past("TRF TO ADA OBI"), plan.past("TRF TO ADA OBI")
        plan.file(first, to=plan.family)
        assert plan.tx(left_out).unsorted

    def test_adding_a_category_files_the_others_it_was_missing_for(self, plan: History):
        first, left_out = plan.past("NETFLIX.COM"), plan.past("NETFLIX.COM")
        other, waiting = plan.past("SPOTIFY AB"), plan.alert("SPOTIFY AB")
        [offer] = [g["add"] for g in plan.to_sort()["groups"] if g["name"] == "Netflix"]
        done = plan.post("categorise", transaction_ids=[first], add=offer["kind"])
        added = done["category"]["id"]
        assert [plan.tx(i).category_id for i in (first, other)] == [added, added]
        assert plan.tx(left_out).unsorted
        assert plan.tx(waiting).category_id is None

    def test_an_answer_in_review_files_history_too(self, plan: History):
        old, new = plan.past("TRF TO ADA OBI"), plan.alert("TRF TO ADA OBI")
        done = plan.file(new, to=plan.family)
        assert done["streak"] is not None
        assert plan.tx(old).category_id == plan.family
        plan.undo(done)
        assert plan.tx(old).unsorted

    def test_undo_brings_them_back(self, plan: History):
        old = plan.past("TRF TO ADA OBI")
        plan.undo(plan.file(old, to=plan.family))
        assert plan.names() == ["Ada Obi"]

    def test_editing_one_offers_the_others_in_history(self, plan: History):
        first, _ = plan.past("TRF TO ADA OBI"), plan.past("TRF TO ADA OBI")
        plan.alert("TRF TO ADA OBI")
        body = plan.client.patch(
            f"{PLAN_URL}/transactions/{first}", json={"category_id": plan.family}
        ).json()
        assert body["others_to_review"] == 1
        plan.post("others", transaction_id=first)
        assert (plan.left(), plan.waits()) == (0, 1)


class TestOldTransfers:
    def test_the_only_two_that_match_are_a_transfer(self, plan: History):
        out = plan.past("TRF TO OPAY", -9000)
        into = plan.past("TRF FROM GTB", 9000, account=plan.opay, at=PAST + timedelta(hours=20))
        assert plan.pair() == 1
        assert plan.tx(out).transfer_id == plan.tx(into).transfer_id is not None
        assert plan.pair() == 0

    def test_a_prediction_gives_way(self, plan: History):
        """The first statement was read, and filed, before the other came."""
        out = plan.tx(plan.past("TRF TO OPAY", -9000))
        out.category_id, out.categorization_source = plan.food, "keyword"
        plan.past("TRF FROM GTB", 9000, account=plan.opay, filed=False)
        assert plan.pair() == 1
        assert plan.tx(str(out.id)).category_id is None

    @pytest.mark.parametrize("second", ["out", "into"])
    def test_with_several_the_user_is_asked(self, plan: History, second: str):
        out = plan.past("TRF TO OPAY", -9000)
        into = plan.past("TRF FROM GTB", 9000, account=plan.opay)
        if second == "out":
            plan.past("TRF TO ADA OBI", -9000)
        else:
            plan.past("TRF FROM BAYO COLE", 9000, account=plan.opay)
        assert plan.pair() == 0
        card = next(c for c in plan.to_sort()["cards"] if c["transaction"]["id"] == out)
        assert (card["ask"], len(card["halves"])) == ("transfer", 1 if second == "out" else 2)
        done = plan.post("transfer", transaction_id=out, match_id=into)
        assert done["streak"] is None
        assert plan.tx(out).transfer_id == plan.tx(into).transfer_id is not None

    @pytest.mark.parametrize(
        ("narration", "days", "amount"),
        [
            ("TRF TO OPAY", 3, 9000),  # too far apart
            ("TRF TO OPAY", 0, 8950),  # not the same amount
            ("NETFLIX.COM", 0, 9000),  # spent
        ],
    )
    def test_what_isnt_one_stays(self, plan: History, narration: str, days: int, amount: int):
        plan.past(narration, -9000)
        plan.past("TRF FROM GTB", amount, account=plan.opay, at=PAST + timedelta(days=days))
        assert plan.pair() == 0

    def test_what_the_user_filed_stays(self, plan: History):
        plan.file(plan.past("TRF TO OPAY", -9000), to=plan.family)
        plan.past("TRF FROM GTB", 9000, account=plan.opay)
        assert plan.pair() == 0

    def test_undone_on_the_transaction_it_stays_undone(self, plan: History):
        out = plan.past("TRF TO OPAY", -9000)
        plan.past("TRF FROM GTB", 9000, account=plan.opay)
        plan.pair()
        assert plan.client.delete(f"{PLAN_URL}/transactions/{out}/transfer").status_code == 200
        assert plan.pair() == 0
        assert plan.names() == ["Opay"]

    @pytest.mark.parametrize("counts", ["out", "into"])
    def test_a_half_that_counts_is_never_paired_by_itself(self, plan: History, counts: str):
        """The other account started later. Review asks about money out that
        counts; money in that counts would leave the Plan."""
        later = clock.day_start(date(2026, 4, 1))
        account = plan.db.get(BankAccount, plan.gtb if counts == "out" else plan.opay)
        assert account is not None
        account.starts_at = later
        plan.db.commit()
        out = plan.past("TRF TO OPAY", -9000)
        plan.past("TRF FROM GTB", 9000, account=plan.opay)
        assert plan.pair() == 0
        if counts == "out":
            assert plan.card(out)["ask"] == "transfer"
        else:
            assert plan.names() == ["Opay"]


def test_the_worker_pairs_before_it_files(plan: History, monkeypatch: pytest.MonkeyPatch):
    from app.worker import tasks

    monkeypatch.setattr(tasks, "SessionLocal", lambda: plan.db)
    monkeypatch.setattr(plan.db, "close", lambda: None)
    out = plan.past("TRF TO OPAY RENT", -9000, filed=False)
    into = plan.past("TRF FROM GTB", 9000, account=plan.opay, filed=False)
    alone = plan.past("BOLT RIDE", filed=False)
    tasks.categorize_transactions.run([out, into, alone])
    assert plan.tx(out).transfer_id == plan.tx(into).transfer_id is not None
    assert plan.tx(alone).category_id == plan.transport
