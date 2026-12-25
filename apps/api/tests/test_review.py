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

"""Review: what waits for the user, what each answer does, and undoing it."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.category import Category, CategoryGroup
from app.models.review_undo import ReviewUndo
from app.models.transaction import Transaction, in_review
from app.models.user_category_rule import UserCategoryRule
from app.services import review_undo
from app.services.categorization import file_transactions
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)

NOON = datetime(2026, 5, 20, 12, tzinfo=UTC)
URL = f"{PLAN_URL}/review"


class Plan:
    """A Plan with two bank accounts and a few Categories, and its alerts."""

    def __init__(self, client: TestClient, db: Session) -> None:
        self.client, self.db = client, db
        make_user(db)
        self.gtb = make_account(db)
        self.opay = make_account(db, account_number="2222222222")
        self.group = make_group(db, name="Everyday")
        self.food = make_category(db, self.group, name="Chop money", kind="groceries")
        self.transport = make_category(db, self.group, name="Transport", kind="transport")
        self.family = make_category(db, self.group, name="Family", kind="family_support")

    def alert(
        self,
        narration: str,
        amount: int = -5000,
        *,
        account: str | None = None,
        at: datetime = NOON,
        source: str = "bank_alert",
        filed: bool = True,
    ) -> str:
        """A transaction the bank reported, filed as the worker files it."""
        tx_id = make_transaction(
            self.db,
            TEST_PLAN_ID,
            account or self.gtb,
            amount=amount,
            tx_type="debit" if amount < 0 else "credit",
            narration=narration,
            date=at,
            source=source,
        )
        if filed:
            file_transactions(self.db, [self.tx(tx_id)])
            self.db.commit()
        return tx_id

    def tx(self, tx_id: str) -> Transaction:
        tx = self.db.get(Transaction, tx_id)
        assert tx is not None
        self.db.refresh(tx)
        return tx

    def read(self) -> dict[str, Any]:
        resp = self.client.get(URL)
        assert resp.status_code == 200, resp.text
        return resp.json()

    def card(self, tx_id: str) -> dict[str, Any]:
        return next(c for c in self.read()["cards"] if c["transaction"]["id"] == tx_id)

    def post(self, action: str, status: int = 200, **body: Any) -> dict[str, Any]:
        resp = self.client.post(f"{URL}/{action}", json=body)
        assert resp.status_code == status, resp.text
        return resp.json()

    def file(self, *tx_ids: str, to: str | None) -> dict[str, Any]:
        return self.post("categorise", transaction_ids=list(tx_ids), category_id=to)

    def differ(self, narration: str) -> None:
        """Two choices for a Merchant that don't agree: food, the latest, and family."""
        first, second = self.alert(narration), self.alert(narration)
        self.file(first, to=self.family)
        self.file(second, to=self.food)

    def undo(self, done: dict[str, Any], status: int = 204) -> None:
        resp = self.client.post(f"{URL}/undo/{done['undo_id']}")
        assert resp.status_code == status, resp.text
        self.db.expire_all()

    def waits(self) -> int:
        return self.client.get(f"{URL}/count").json()["count"]


@pytest.fixture()
def plan(client: TestClient, db: Session) -> Plan:
    return Plan(client, db)


class TestPredictions:
    def test_the_merchants_kind_finds_a_renamed_category(self, plan: Plan):
        tx = plan.tx(plan.alert("SHOPRITE IKEJA"))
        assert (tx.category_id, tx.categorization_source) == (plan.food, "global_merchant")
        assert tx.predicted and tx.to_review

    def test_a_ride_goes_to_transport_when_theres_nothing_closer(self, plan: Plan):
        assert plan.tx(plan.alert("BOLT RIDE LAGOS")).category_id == plan.transport

    def test_a_category_that_isnt_there_is_offered_not_made(self, plan: Plan):
        tx_id = plan.alert("KFC LEKKI")
        assert plan.tx(tx_id).category_id is None
        assert plan.card(tx_id)["add"] == {
            "kind": "eating_out",
            "name": "Eating out",
            "emoji": "🍲",
        }
        assert plan.db.query(Category).filter(Category.kind == "eating_out").count() == 0

    def test_a_banks_charge_is_settled(self, plan: Plan):
        charges = make_category(plan.db, plan.group, name="Charges", kind="bank_charges")
        tx = plan.tx(plan.alert("SMS ALERT CHARGE", -4))
        assert (tx.category_id, tx.categorization_source) == (charges, "bank_charge")
        assert not tx.to_review

    def test_a_transaction_the_user_typed_is_theirs_not_the_banks(self, plan: Plan):
        make_category(plan.db, plan.group, name="Charges", kind="bank_charges")
        assert plan.tx(plan.alert("transfer fee", -10, source="manual")).category_id is None

    def test_people_with_similar_names_are_different_merchants(self, plan: Plan):
        first, second = plan.alert("CHIDI OKAFOR"), plan.alert("CHIDI OKORO")
        plan.file(first, to=plan.family)
        assert plan.tx(second).category_id is None

    def test_in_review_is_the_same_in_sql_and_python(self, plan: Plan):
        plan.alert("KFC LEKKI")
        plan.alert("SHOPRITE")
        plan.alert("SALARY MAY", 900_000)
        plan.file(plan.alert("ADA OBI"), to=plan.family)
        plan.alert("ADA OBI", 5000)
        make_transaction(plan.db, TEST_PLAN_ID, plan.gtb, source="system")
        in_sql = {
            str(t.id)
            for t in plan.db.query(Transaction).join(Transaction.account).filter(in_review())
        }
        assert in_sql == {str(t.id) for t in plan.db.query(Transaction) if t.to_review}
        assert len(in_sql) == plan.waits() == 3


class TestRules:
    def test_where_one_is_filed_says_where_its_kind_goes(self, plan: Plan):
        """Their own Category has no kind, but KFC there says what it's for."""
        mine = make_category(plan.db, plan.group, name="Enjoyment")
        plan.file(plan.alert("KFC LEKKI"), to=mine)
        tx = plan.tx(plan.alert("DOMINOS PIZZA"))
        assert (tx.category_id, tx.predicted) == (mine, True)

    def test_a_name_unlike_its_description_still_says_its_kind(self, plan: Plan):
        mine = make_category(plan.db, plan.group, name="Light")
        plan.file(plan.alert("IKEDC PREPAID"), to=mine)
        assert plan.tx(plan.alert("EKEDC PREPAID")).category_id == mine

    def test_a_kind_filed_in_two_places_is_offered_instead(self, plan: Plan):
        plan.file(plan.alert("KFC LEKKI"), to=plan.family)
        chicken = plan.alert("CHICKEN REPUBLIC")
        plan.file(chicken, to=plan.food)
        tx = plan.alert("DOMINOS PIZZA")
        assert plan.tx(tx).category_id is None
        assert plan.card(tx)["add"]["kind"] == "eating_out"

    def test_the_users_choice_files_the_next_one_without_asking(self, plan: Plan):
        plan.file(plan.alert("MAMA PUT YABA"), to=plan.food)
        tx = plan.tx(plan.alert("MAMA PUT YABA"))
        assert (tx.category_id, tx.categorization_source) == (plan.food, "exact_match")
        assert plan.waits() == 0

    def test_a_choice_predicts_the_others_that_wait(self, plan: Plan):
        first, second = plan.alert("ADA OBI"), plan.alert("ADA OBI")
        plan.file(first, to=plan.family)
        other = plan.tx(second)
        assert (other.category_id, other.predicted) == (plan.family, True)

    def test_choices_that_differ_only_predict(self, plan: Plan):
        plan.file(plan.alert("ADA OBI"), to=plan.family)
        plan.client.patch(
            f"{PLAN_URL}/transactions/{plan.alert('ADA OBI')}", json={"category_id": plan.food}
        )
        tx = plan.tx(plan.alert("ADA OBI"))
        assert (tx.category_id, tx.categorization_source) == (plan.food, "last_choice")
        assert tx.to_review

    def test_correcting_a_mistake_corrects_the_rule(self, plan: Plan):
        first = plan.alert("ADA OBI")
        plan.file(first, to=plan.food)
        plan.client.patch(f"{PLAN_URL}/transactions/{first}", json={"category_id": plan.family})
        tx = plan.tx(plan.alert("ADA OBI"))
        assert (tx.category_id, tx.categorization_source) == (plan.family, "exact_match")

    def test_deleting_the_only_one_ends_the_rule(self, plan: Plan):
        first = plan.alert("ADA OBI")
        plan.file(first, to=plan.family)
        plan.client.delete(f"{PLAN_URL}/transactions/{first}")
        assert plan.db.query(UserCategoryRule).count() == 0

    def test_merging_two_categories_settles_choices_that_differed(self, plan: Plan):
        plan.differ("ADA OBI")
        assert plan.db.query(UserCategoryRule).one().agreed is False
        resp = plan.client.delete(
            f"{PLAN_URL}/categories/{plan.food}", params={"merge_into": plan.family}
        )
        assert resp.status_code == 204
        plan.db.expire_all()
        assert plan.db.query(UserCategoryRule).one().agreed is True


class TestReading:
    def test_the_same_merchant_is_one_group(self, plan: Plan):
        shops = [plan.alert(f"SHOPRITE {place}") for place in ("IKEJA", "LEKKI", "SURULERE")]
        single = plan.alert("BOLT RIDE")
        read = plan.read()
        (group,) = read["groups"]
        assert {t["id"] for t in group["transactions"]} == set(shops)
        assert (group["name"], group["total"]) == ("Shoprite", 15_000)
        assert group["category"]["name"] == "Chop money"
        assert [c["transaction"]["id"] for c in read["cards"]] == [single]
        assert read["count"] == 4

    def test_history_and_income_dont_wait(self, plan: Plan):
        old = make_account(plan.db, account_number="3333333333", start_date=date(2026, 6, 1))
        plan.alert("KFC", account=old)
        plan.alert("SALARY MAY", 900_000)
        assert plan.read()["count"] == plan.waits() == 0

    def test_suggestions_end_with_what_the_user_spends_in(self, plan: Plan):
        for _ in range(2):
            plan.file(plan.alert("MAMA PUT", at=datetime.now(UTC)), to=plan.food)
        plan.file(plan.alert("DANFO", at=datetime.now(UTC)), to=plan.transport)
        card = plan.card(plan.alert("SOMEONE NEW"))
        assert [c["id"] for c in card["suggestions"]] == [plan.food, plan.transport]

    def test_only_so_many_cards_are_read_at_once(self, plan: Plan, monkeypatch: pytest.MonkeyPatch):
        monkeypatch.setattr("app.services.review.CARDS", 2)
        for name in ("ADA", "BOLA", "CHIDI"):
            plan.alert(name)
        read = plan.read()
        assert (len(read["cards"]), read["count"]) == (2, 3)


class TestAnswers:
    def test_confirming_keeps_the_category_and_makes_the_rule(self, plan: Plan):
        shops = [plan.alert("SHOPRITE IKEJA"), plan.alert("SHOPRITE LEKKI")]
        done = plan.post("confirm", transaction_ids=shops)
        assert done["changed"] == 2
        assert plan.waits() == 0
        assert plan.tx(plan.alert("SHOPRITE YABA")).categorization_source == "exact_match"

    def test_money_out_without_a_category_cant_be_confirmed(self, plan: Plan):
        done = plan.post("confirm", transaction_ids=[plan.alert("ADA OBI")])
        assert (done["changed"], done["undo_id"]) == (0, None)
        assert plan.waits() == 1

    def test_an_answer_sent_twice_does_nothing_more(self, plan: Plan):
        tx = plan.alert("ADA OBI")
        assert plan.file(tx, to=plan.family)["changed"] == 1
        assert plan.file(tx, to=plan.food) == {
            "undo_id": None,
            "changed": 0,
            "category": {"id": plan.food, "name": "Chop money", "emoji": None},
            "streak": None,
        }
        assert plan.tx(tx).category_id == plan.family

    def test_adding_the_category_files_it_and_predicts_the_rest(self, plan: Plan):
        kfc, domino = plan.alert("KFC LEKKI"), plan.alert("DOMINOS PIZZA")
        done = plan.post("categorise", transaction_ids=[kfc], add="eating_out")
        category = plan.db.get(Category, done["category"]["id"])
        assert category is not None
        assert (category.name, category.group.name) == ("Eating out", "Fun")
        assert (plan.tx(kfc).category_id, plan.tx(kfc).to_review) == (category.id, False)
        assert (plan.tx(domino).category_id, plan.tx(domino).predicted) == (category.id, True)

    def test_adding_one_thats_hidden_shows_it_again(self, plan: Plan):
        hidden = make_category(plan.db, plan.group, name="Chops", kind="eating_out")
        plan.client.patch(f"{PLAN_URL}/categories/{hidden}", json={"is_hidden": True})
        tx = plan.alert("KFC LEKKI")
        assert plan.tx(tx).category_id is None
        done = plan.post("categorise", transaction_ids=[tx], add="eating_out")
        assert done["category"]["id"] == hidden
        assert plan.db.get(Category, hidden).is_hidden is False  # type: ignore[union-attr]
        plan.undo(done)
        assert plan.db.get(Category, hidden).is_hidden is True  # type: ignore[union-attr]

    def test_another_plans_category_is_refused(self, plan: Plan):
        body = {"transaction_ids": [plan.alert("ADA")], "category_id": plan.gtb}
        plan.post("categorise", 422, **body)

    def test_editing_offers_to_file_the_others_too(self, plan: Plan):
        first, second, third = (plan.alert("SHOPRITE") for _ in range(3))
        edited = plan.client.patch(
            f"{PLAN_URL}/transactions/{first}", json={"category_id": plan.family}
        ).json()
        assert (edited["others_to_review"], edited["to_review"]) == (2, False)
        done = plan.post("others", transaction_id=first)
        assert done["changed"] == 2
        assert {plan.tx(t).category_id for t in (second, third)} == {plan.family}
        assert plan.waits() == 0

    def test_a_category_named_for_its_kind_is_found(self, plan: Plan):
        tx = plan.alert("KFC LEKKI")
        plan.client.post(
            f"{PLAN_URL}/categories", json={"group_id": plan.group, "name": "eating out"}
        )
        assert plan.tx(tx).predicted


class TestMoneyIn:
    def test_a_reversal_goes_back_where_it_was_spent(self, plan: Plan):
        plan.file(plan.alert("ADA OBI", -7000), to=plan.family)
        tx = plan.tx(plan.alert("RVSL ADA OBI", 7000))
        assert (tx.category_id, tx.categorization_source) == (plan.family, "reversal")
        assert plan.card(tx.id)["ask"] == "refund"

    def test_someone_the_user_paid_is_asked_about_and_stays_income(self, plan: Plan):
        plan.file(plan.alert("ADA OBI", -7000), to=plan.family)
        tx = plan.alert("ADA OBI", 3000)
        assert plan.tx(tx).category_id is None
        card = plan.card(tx)
        assert (card["ask"], card["category"]) == ("refund", None)
        assert card["suggestions"][0]["id"] == plan.family

    @pytest.mark.parametrize(
        ("out", "back"),
        [
            ("TRF TO CHIOMA EZE", "TRF FROM CHIOMA EZE"),
            ("TRANSFER TO CHIOMA EZE", "TRANSFER FROM CHIOMA EZE"),
            ("NIP TRANSFER TO CHIOMA EZE", "NIP TRSF FRM CHIOMA EZE"),
        ],
    )
    def test_money_to_and_from_someone_is_the_same_person(self, plan: Plan, out: str, back: str):
        plan.file(plan.alert(out, -7000), to=plan.family)
        assert plan.card(plan.alert(back, 3000))["ask"] == "refund"

    def test_income_is_remembered(self, plan: Plan):
        plan.file(plan.alert("ADA OBI", -7000), to=plan.family)
        plan.file(plan.alert("ADA OBI", 3000), to=None)
        assert not plan.tx(plan.alert("ADA OBI", 4000)).to_review

    def test_a_refund_is_remembered(self, plan: Plan):
        plan.file(plan.alert("ADA OBI", -7000), to=plan.family)
        plan.file(plan.alert("ADA OBI", 3000), to=plan.family)
        tx = plan.tx(plan.alert("ADA OBI", 4000))
        assert (tx.category_id, tx.to_review) == (plan.family, False)

    def test_money_out_is_never_income(self, plan: Plan):
        assert plan.file(plan.alert("ADA OBI"), to=None)["changed"] == 0


class TestTransfers:
    def test_the_same_amount_in_another_account_is_asked_about(self, plan: Plan):
        out = plan.alert("TRF TUNDE", -20_000)
        back = plan.alert("TUNDE", 20_000, account=plan.opay, at=NOON + timedelta(minutes=2))
        read = plan.read()
        assert read["count"] == 1  # one question about both
        (card,) = read["cards"]
        assert card["ask"] == "transfer"
        assert [h["id"] for h in card["halves"]] == [back]
        plan.post("transfer", transaction_id=out, match_id=back)
        assert plan.tx(out).transfer_id == plan.tx(back).transfer_id is not None
        assert plan.waits() == 0

    def test_a_prediction_gives_way_to_the_question(self, plan: Plan):
        plan.differ("TUNDE A")
        out = plan.alert("TUNDE A", -20_000)
        assert plan.tx(out).predicted
        plan.alert("TUNDE A", 20_000, account=plan.opay)
        assert plan.card(out)["ask"] == "transfer"

    def test_a_known_merchant_is_never_a_transfer(self, plan: Plan):
        out = plan.alert("SHOPRITE IKEJA", -20_000)
        plan.alert("SOMEONE", 20_000, account=plan.opay)
        assert plan.card(out)["ask"] == "category"

    def test_saying_no_asks_for_its_category(self, plan: Plan):
        plan.differ("ADA OBI")
        out = plan.alert("ADA OBI", -20_000)
        back = plan.alert("ADA OBI", 20_000, account=plan.opay)
        done = plan.post("not-transfer", transaction_id=out)
        card = plan.card(out)
        assert (card["ask"], card["category"]["id"]) == ("category", plan.food)
        # Someone they've paid sent it, so it may be a refund.
        assert plan.card(back)["ask"] == "refund"
        plan.undo(done)
        assert plan.card(out)["ask"] == "transfer"
        assert plan.waits() == 1

    def test_cash_withdrawn_goes_to_the_cash_account_when_there_is_one(self, plan: Plan):
        out = plan.alert("ATM WITHDRAWAL IKEJA", -20_000)
        assert plan.card(out)["ask"] == "category"
        cash = plan.client.post(
            f"{PLAN_URL}/accounts",
            json={"name": "Wallet", "account_type": "cash", "currency": "NGN", "balance": 0},
        )
        assert cash.status_code == 201, cash.text
        card = plan.card(out)
        assert (card["ask"], card["to_account_id"]) == ("transfer", cash.json()["id"])
        done = plan.post("transfer", transaction_id=out, account_id=card["to_account_id"])
        assert plan.tx(out).transfer_id is not None
        assert plan.db.query(Transaction).filter(Transaction.recorded_half).count() == 1
        plan.undo(done)
        assert plan.db.query(Transaction).filter(Transaction.recorded_half).count() == 0
        assert plan.card(out)["ask"] == "transfer"

    def test_unmarking_one_doesnt_ask_again(self, plan: Plan):
        out = plan.alert("TUNDE", -20_000)
        back = plan.alert("TUNDE", 20_000, account=plan.opay)
        plan.post("transfer", transaction_id=out, match_id=back)
        assert plan.client.delete(f"{PLAN_URL}/transactions/{out}/transfer").status_code == 200
        assert plan.card(out)["ask"] == "category"


class TestDuplicates:
    def _two(self, plan: Plan) -> tuple[str, str]:
        """An alert, then the same payment added by hand."""
        bank = plan.alert("MAMA PUT YABA", -3000)
        mine = plan.client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": plan.gtb,
                "date": NOON.isoformat(),
                "amount": 3000,
                "type": "debit",
                "narration": "lunch",
                "category_id": plan.food,
                "memo": "with Tolu",
            },
        ).json()
        return bank, mine["id"]

    def test_one_added_after_its_alert_is_asked_about(self, plan: Plan):
        bank, mine = self._two(plan)
        card = plan.card(mine)
        assert (card["ask"], card["duplicate_of"]["id"]) == ("duplicate", bank)

    def test_the_banks_one_stays_with_what_the_user_said(self, plan: Plan):
        bank, mine = self._two(plan)
        done = plan.post("duplicate", transaction_id=mine, same=True)
        kept = plan.tx(bank)
        assert (kept.category_id, kept.memo) == (plan.food, "with Tolu")
        assert kept.confirmed_at is not None
        assert plan.db.query(Transaction).count() == 1
        assert plan.waits() == 0
        plan.undo(done)
        assert plan.db.query(Transaction).count() == 2
        assert (plan.tx(bank).category_id, plan.tx(bank).memo) == (None, None)
        assert plan.tx(mine).possible_duplicate_of == bank

    def test_two_payments_both_stay(self, plan: Plan):
        bank, mine = self._two(plan)
        plan.post("duplicate", transaction_id=mine, same=False)
        assert plan.db.query(Transaction).count() == 2
        assert plan.waits() == 1  # the bank's still needs a Category
        plan.post("duplicate", 409, transaction_id=mine, same=True)

    def test_references_move_to_the_one_that_stays(self, plan: Plan):
        first, second = plan.alert("ADA", filed=False), plan.alert("ADA", filed=False)
        plan.tx(first).external_ref = "ALERT-1"
        listed = plan.tx(second)
        listed.statement_ref, listed.possible_duplicate_of = "ROW-1", first
        plan.db.commit()
        done = plan.post("duplicate", transaction_id=second, same=True)
        kept = plan.db.query(Transaction).one()
        assert (kept.id, kept.external_ref, kept.statement_ref) == (second, "ALERT-1", "ROW-1")
        plan.undo(done)
        assert plan.tx(first).external_ref == "ALERT-1"
        assert plan.tx(second).external_ref is None


class TestUndo:
    def test_everything_goes_back_with_the_rule(self, plan: Plan):
        first, second = plan.alert("ADA OBI"), plan.alert("ADA OBI")
        done = plan.file(first, to=plan.family)
        assert plan.tx(second).predicted
        plan.undo(done)
        for tx in (first, second):
            assert (plan.tx(tx).category_id, plan.tx(tx).confirmed_at) == (None, None)
        assert plan.db.query(UserCategoryRule).count() == 0
        plan.undo(done, 404)

    def test_the_category_it_added_goes_too(self, plan: Plan):
        tx = plan.alert("KFC LEKKI")
        done = plan.post("categorise", transaction_ids=[tx], add="eating_out")
        plan.undo(done)
        assert plan.tx(tx).category_id is None
        assert plan.db.query(Category).filter(Category.kind == "eating_out").count() == 0
        assert plan.db.query(CategoryGroup).count() == 1

    def test_the_category_stays_once_something_else_uses_it(self, plan: Plan):
        tx = plan.alert("KFC LEKKI")
        done = plan.post("categorise", transaction_ids=[tx], add="eating_out")
        later = plan.alert("KFC YABA")
        plan.undo(done)
        assert plan.tx(later).category_id == done["category"]["id"]

    def test_what_changed_since_stays(self, plan: Plan):
        tx = plan.alert("ADA OBI")
        done = plan.file(tx, to=plan.family)
        plan.client.patch(f"{PLAN_URL}/transactions/{tx}", json={"memo": "school"})
        plan.undo(done, 409)
        assert plan.tx(tx).category_id == plan.family

    def test_undo_twice_in_a_row_goes_back_two_steps(self, plan: Plan):
        first, second = plan.alert("ADA OBI"), plan.alert("BOLA ADE")
        one, two = plan.file(first, to=plan.family), plan.file(second, to=plan.food)
        plan.undo(two)
        plan.undo(one)
        assert plan.waits() == 2

    def test_its_kept_for_a_day(self, plan: Plan):
        plan.file(plan.alert("ADA OBI"), to=plan.family)
        saved = plan.db.query(ReviewUndo).one()
        assert str(saved.user_id) == TEST_USER_ID
        review_undo.purge(plan.db)
        assert plan.db.query(ReviewUndo).count() == 1
        saved.created_at = datetime.now(UTC) - timedelta(days=2)
        plan.db.commit()
        review_undo.purge(plan.db)
        assert plan.db.query(ReviewUndo).count() == 0
