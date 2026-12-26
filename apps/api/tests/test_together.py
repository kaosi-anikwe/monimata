# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""MoniMata Together: inviting, joining, leaving, handing a plan over, and what
people are told."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import CurrentUser, get_current_user
from app.main import app
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.plan import Plan, PlanInvite, PlanMember, PlanRole
from app.models.transaction import Transaction
from app.models.user import User
from app.services.balances import balances
from app.services.erasure import erase_plans
from app.services.held_alerts import place
from app.services.nudge_engine import PUSH_SCREEN
from app.services.together import tell, tell_lapsed
from tests.conftest import (
    PLAN_URL,
    PLAN_URL_2,
    TEST_PLAN_ID,
    TEST_PLAN_ID_2,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_transaction,
    make_user,
    subscribe,
)

ADA, BOLA = TEST_USER_ID, TEST_USER_ID_2


def _as(user_id: str) -> None:
    """Who the next requests are from."""
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id=user_id)


def _person(db: Session, name: str, user_id: str | None = None, *, pays: bool = False) -> str:
    user_id = user_id or str(uuid.uuid4())
    make_user(db, user_id, subscribed=pays)
    db.query(User).filter_by(id=user_id).update({"first_name": name})
    db.commit()
    return user_id


def _join(db: Session, user_id: str, plan_id: str = TEST_PLAN_ID, days_ago: int = 0) -> None:
    db.add(
        PlanMember(
            plan_id=plan_id,
            user_id=user_id,
            role=PlanRole.member,
            created_at=datetime.now(UTC) - timedelta(days=days_ago),
        )
    )
    db.commit()


def _plan(db: Session, owner: str, name: str = "Second") -> str:
    plan = Plan(name=name, created_by=owner)
    db.add(plan)
    db.flush()
    db.add(PlanMember(plan_id=plan.id, user_id=owner, role=PlanRole.owner))
    db.commit()
    return plan.id


def _account(db: Session, plan_id: str, added_by: str, **fields) -> str:
    account_id = make_account(db, plan_id, **fields)
    db.query(BankAccount).filter_by(id=account_id).update({"added_by": added_by})
    db.commit()
    return account_id


def _closed(db: Session, account_id: str) -> bool:
    db.expire_all()
    account = db.get(BankAccount, account_id)
    assert account is not None
    return account.closed_at is not None


def _invite(client: TestClient, **body: str) -> str:
    """The code of a new invite's link."""
    resp = client.post(f"{PLAN_URL}/invites", json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()["link"].split("code=")[1]


def _told(db: Session, user_id: str) -> list[tuple[str, str | None]]:
    rows = db.query(Nudge).filter_by(user_id=user_id).order_by(Nudge.created_at)
    return [(n.trigger_type, n.title) for n in rows]


def _roles(db: Session, plan_id: str = TEST_PLAN_ID) -> dict[str, str]:
    db.expire_all()
    return {m.user_id: m.role.value for m in db.query(PlanMember).filter_by(plan_id=plan_id)}


@pytest.fixture()
def ada(client: TestClient, db: Session) -> TestClient:
    """Ada, who pays, and Bola, who doesn't, each with a plan. Requests are
    Ada's until ``_as`` says otherwise."""
    _person(db, "Ada", ADA, pays=True)
    _person(db, "Bola", BOLA)
    db.query(Plan).filter_by(id=TEST_PLAN_ID).update({"name": "Home"})
    db.commit()
    return client


class TestInviting:
    def test_a_link_brings_one_person_in(self, ada: TestClient, db: Session):
        code = _invite(ada)

        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").json() == {"plan_id": TEST_PLAN_ID}

        assert _roles(db) == {ADA: "owner", BOLA: "member"}
        assert _told(db, ADA) == [("plan_joined", "Bola joined Home")]
        assert _told(db, BOLA) == []
        # The plan works for them without a subscription of their own.
        assert ada.get(f"{PLAN_URL}/accounts").status_code == 200

    def test_the_same_person_can_open_it_again_but_nobody_else(self, ada: TestClient, db: Session):
        code, chidi = _invite(ada), _person(db, "Chidi")
        _as(BOLA)
        ada.post(f"/invites/{code}/accept")

        assert ada.post(f"/invites/{code}/accept").status_code == 200
        _as(chidi)
        assert ada.post(f"/invites/{code}/accept").status_code == 409
        assert set(_roles(db)) == {ADA, BOLA}
        assert len(_told(db, ADA)) == 1

    def test_the_owner_opening_their_own_link_doesnt_use_it(self, ada: TestClient, db: Session):
        code = _invite(ada)
        assert ada.post(f"/invites/{code}/accept").status_code == 200
        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").status_code == 200

    def test_someone_removed_cant_use_their_old_link(self, ada: TestClient, db: Session):
        code = _invite(ada)
        _as(BOLA)
        ada.post(f"/invites/{code}/accept")
        _as(ADA)
        ada.delete(f"{PLAN_URL}/members/{BOLA}")

        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").status_code == 409

    def test_three_places_and_a_waiting_link_holds_one(self, ada: TestClient, db: Session):
        _join(db, BOLA)
        _invite(ada)
        _invite(ada)

        assert ada.post(f"{PLAN_URL}/invites", json={}).status_code == 409
        body = ada.get(f"{PLAN_URL}/together").json()
        assert (body["places_left"], len(body["invites"])) == (0, 2)

        invite_id = body["invites"][0]["id"]
        assert ada.delete(f"{PLAN_URL}/invites/{invite_id}").status_code == 204
        assert ada.get(f"{PLAN_URL}/together").json()["places_left"] == 1

    def test_an_expired_link_frees_its_place_and_doesnt_work(self, ada: TestClient, db: Session):
        code = _invite(ada)
        db.query(PlanInvite).update({"expires_at": datetime.now(UTC) - timedelta(minutes=1)})
        db.commit()

        assert ada.get(f"{PLAN_URL}/together").json()["places_left"] == 3
        assert ada.get(f"/invites/{code}").json()["state"] == "expired"
        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").status_code == 409

    def test_a_cancelled_link_is_gone(self, ada: TestClient, db: Session):
        code = _invite(ada)
        invite_id = ada.get(f"{PLAN_URL}/together").json()["invites"][0]["id"]
        ada.delete(f"{PLAN_URL}/invites/{invite_id}")

        assert ada.get(f"/invites/{code}").status_code == 404
        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").status_code == 404

    def test_the_places_are_for_people_not_plans(self, ada: TestClient, db: Session):
        """Someone in two of the owner's plans takes one place."""
        second = _plan(db, ADA)
        _join(db, BOLA)
        _join(db, BOLA, second)
        assert ada.get(f"{PLAN_URL}/together").json()["places_left"] == 2

    def test_someone_known_is_picked_and_told(self, ada: TestClient, db: Session):
        second = _plan(db, ADA, "Shop")
        _join(db, BOLA)
        url = f"/plans/{second}"
        body = ada.get(f"{url}/together").json()
        assert body["known"] == [{"user_id": BOLA, "name": "Bola"}]

        made = ada.post(f"{url}/invites", json={"user_id": BOLA}).json()

        assert (made["name"], made["link"]) == ("Bola", None)
        body = ada.get(f"{url}/together").json()
        assert (body["known"], body["places_left"]) == ([], 2)
        update = db.query(Nudge).filter_by(user_id=BOLA).one()
        assert update.title == "Ada wants to share Shop with you"
        assert update.plan_id is None
        assert update.context["screen"] == "invite"
        code = update.context["invite_code"]

        # Only theirs to open.
        _as(_person(db, "Chidi"))
        assert ada.post(f"/invites/{code}/accept").status_code == 404
        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").status_code == 200
        assert _roles(db, second)[BOLA] == "member"

    def test_only_someone_known_can_be_picked(self, ada: TestClient, db: Session):
        assert ada.post(f"{PLAN_URL}/invites", json={"user_id": BOLA}).status_code == 409

    def test_not_while_the_plan_is_locked(self, ada: TestClient, db: Session):
        code = _invite(ada)
        subscribe(db, ADA, days=-1)
        db.commit()

        assert ada.post(f"{PLAN_URL}/invites", json={}).status_code == 402
        assert ada.get(f"/invites/{code}").json()["state"] == "paused"
        _as(BOLA)
        assert ada.post(f"/invites/{code}/accept").status_code == 409

    def test_only_the_owner(self, ada: TestClient, db: Session):
        chidi = _person(db, "Chidi")
        _join(db, BOLA)
        _join(db, chidi)
        _invite(ada)
        invite_id = ada.get(f"{PLAN_URL}/together").json()["invites"][0]["id"]

        _as(BOLA)
        assert ada.post(f"{PLAN_URL}/invites", json={}).status_code == 403
        assert ada.delete(f"{PLAN_URL}/invites/{invite_id}").status_code == 403
        assert ada.delete(f"{PLAN_URL}/members/{chidi}").status_code == 403
        assert ada.post(f"{PLAN_URL}/owner", json={"user_id": BOLA}).status_code == 403
        body = ada.get(f"{PLAN_URL}/together").json()
        assert [m["name"] for m in body["members"]] == ["Bola", "Ada", "Chidi"]
        assert (body["invites"], body["places_left"], body["known"]) == ([], 0, [])
        assert {m["take_over"] for m in body["members"]} == {None}

    def test_a_stranger_sees_nothing_of_the_plan(self, ada: TestClient, db: Session):
        _as(BOLA)
        assert ada.get(f"{PLAN_URL}/together").status_code == 404
        assert ada.delete(f"{PLAN_URL}/members/{ADA}").status_code == 404


class TestPreview:
    def test_signed_out(self, ada: TestClient, db: Session):
        assert ada.get(f"/invites/{_invite(ada)}").json() == {
            "plan_name": "Home",
            "owner_name": "Ada",
            "state": "open",
            "plan_id": None,
            "accounts_in_both": [],
        }

    def test_signed_in_it_says_what_joining_changes(self, ada: TestClient, db: Session):
        code = _invite(ada)
        _account(db, TEST_PLAN_ID, ADA)
        _account(db, TEST_PLAN_ID_2, BOLA)
        _account(db, TEST_PLAN_ID_2, BOLA, account_number="9999999999")

        def look(user_id: str) -> dict:
            claims = {"sub": user_id, "type": "access"}
            claims |= {"exp": datetime.now(UTC) + timedelta(minutes=5)}  # type: ignore[dict-item]
            token = jwt.encode(claims, settings.SECRET_KEY, "HS256")
            with patch.object(settings, "JWT_PUBLIC_KEY", ""):
                return ada.get(
                    f"/invites/{code}", headers={"Authorization": f"Bearer {token}"}
                ).json()

        assert look(BOLA)["accounts_in_both"] == ["Test"]
        assert look(BOLA)["plan_id"] is None
        assert look(ADA)["plan_id"] == TEST_PLAN_ID

    def test_a_token_that_doesnt_work_is_refused(self, ada: TestClient, db: Session):
        code = _invite(ada)
        resp = ada.get(f"/invites/{code}", headers={"Authorization": "Bearer nonsense"})
        assert resp.status_code == 401


class TestAccountsInBoth:
    def test_joining_closes_the_joiners_copy(self, ada: TestClient, db: Session):
        code = _invite(ada)
        shared = _account(db, TEST_PLAN_ID, ADA)
        own = _account(db, TEST_PLAN_ID_2, BOLA)
        make_transaction(db, TEST_PLAN_ID_2, own, amount=50_000)
        other = _account(db, TEST_PLAN_ID_2, BOLA, account_number="9999999999")

        _as(BOLA)
        ada.post(f"/invites/{code}/accept")

        assert [_closed(db, a) for a in (shared, own, other)] == [False, True, False]
        assert balances(db, [own]).get(own, 0) == 0
        # Its alerts now find the shared one.
        found = place(db, BOLA, "testbank", "7890")
        assert found.account is not None and found.account.id == shared

    def test_it_cant_be_open_in_both_again(self, ada: TestClient, db: Session):
        subscribe(db, BOLA)
        _account(db, TEST_PLAN_ID, ADA)
        own = _account(db, TEST_PLAN_ID_2, BOLA)
        db.query(BankAccount).filter_by(id=own).update({"closed_at": datetime.now(UTC)})
        _join(db, BOLA)

        _as(BOLA)
        assert ada.post(f"{PLAN_URL_2}/accounts/{own}/reopen").status_code == 409

    def test_one_closed_elsewhere_can_be_added_here(self, ada: TestClient, db: Session):
        subscribe(db, BOLA)
        own = _account(db, TEST_PLAN_ID_2, BOLA, account_number="1112223334")
        _join(db, BOLA)
        _as(BOLA)
        body = {
            "bank_slug": "opay",
            "account_number": "1112223334",
            "account_type": "savings",
            "name": "OPay",
            "balance": 0,
            "currency": "NGN",
        }
        assert ada.post(f"{PLAN_URL}/accounts", json=body).status_code == 409

        ada.post(f"{PLAN_URL_2}/accounts/{own}/close", json={})
        resp = ada.post(f"{PLAN_URL}/accounts", json=body)

        assert resp.status_code == 201, resp.text
        added = db.get(BankAccount, resp.json()["id"])
        assert added is not None and added.added_by == BOLA

    def test_an_alert_goes_to_the_account_of_whoever_forwarded_it(
        self, ada: TestClient, db: Session
    ):
        """Some banks' alerts don't say which account they're for."""
        _join(db, BOLA)
        hers = _account(db, TEST_PLAN_ID, ADA)
        his = _account(db, TEST_PLAN_ID, BOLA, account_number="9999999999")

        found = [place(db, who, "testbank", None).account for who in (ADA, BOLA)]

        assert [a.id if a else None for a in found] == [hers, his]


class TestLeaving:
    def test_their_accounts_close_and_their_transactions_stay(self, ada: TestClient, db: Session):
        _join(db, BOLA)
        hers = _account(db, TEST_PLAN_ID, ADA)
        his = _account(db, TEST_PLAN_ID, BOLA, account_number="9999999999")
        make_transaction(db, TEST_PLAN_ID, his, amount=70_000)
        db.add(Nudge(user_id=BOLA, plan_id=TEST_PLAN_ID, trigger_type="nudge", message="Hi"))
        db.commit()

        _as(BOLA)
        assert ada.delete(f"{PLAN_URL}/members/{BOLA}").status_code == 204

        assert _roles(db) == {ADA: "owner"}
        assert (_closed(db, hers), _closed(db, his)) == (False, True)
        amounts = [t.amount for t in db.query(Transaction).filter_by(account_id=his)]
        assert sorted(amounts) == [-70_000, 70_000]
        assert balances(db, [his]).get(his, 0) == 0
        assert _told(db, ADA) == [("plan_left", "Bola left Home")]
        assert _told(db, BOLA) == []
        assert ada.get(f"{PLAN_URL}/export").status_code == 404

    def test_the_owner_removes_someone(self, ada: TestClient, db: Session):
        _join(db, BOLA)

        assert ada.delete(f"{PLAN_URL}/members/{BOLA}").status_code == 204

        assert _roles(db) == {ADA: "owner"}
        update = db.query(Nudge).filter_by(user_id=BOLA).one()
        assert (update.title, update.plan_id) == ("You're no longer in Home", None)
        assert ada.delete(f"{PLAN_URL}/members/{BOLA}").status_code == 404

    def test_the_owner_hands_it_over_before_leaving(self, ada: TestClient, db: Session):
        _join(db, BOLA)
        assert ada.delete(f"{PLAN_URL}/members/{ADA}").status_code == 409

    def test_a_member_can_leave_a_locked_plan(self, ada: TestClient, db: Session):
        _join(db, BOLA)
        subscribe(db, ADA, days=-1)
        db.commit()
        _as(BOLA)
        assert ada.delete(f"{PLAN_URL}/members/{BOLA}").status_code == 204


class TestHandingOver:
    def test_to_someone_who_pays_even_when_the_owner_stopped(self, ada: TestClient, db: Session):
        chidi = _person(db, "Chidi")
        _join(db, BOLA)
        _join(db, chidi)
        subscribe(db, ADA, days=-1)
        db.commit()
        assert ada.get(f"{PLAN_URL}/accounts").status_code == 402
        assert ada.post(f"{PLAN_URL}/owner", json={"user_id": BOLA}).status_code == 409

        subscribe(db, BOLA)
        db.commit()
        options = {
            m["name"]: m["take_over"] for m in ada.get(f"{PLAN_URL}/together").json()["members"]
        }
        assert options == {"Ada": None, "Bola": "yes", "Chidi": "needs_subscription"}
        assert ada.post(f"{PLAN_URL}/owner", json={"user_id": BOLA}).status_code == 204

        assert _roles(db) == {ADA: "member", BOLA: "owner", chidi: "member"}
        assert ada.get(f"{PLAN_URL}/accounts").status_code == 200
        assert _told(db, BOLA) == [("plan_yours", "Home is yours now")]
        assert _told(db, chidi) == [("plan_owner", "Bola owns Home now")]
        assert _told(db, ADA) == []

    def test_not_past_three_people(self, ada: TestClient, db: Session):
        subscribe(db, BOLA)
        _join(db, BOLA)
        for name in ("Chidi", "Dayo", "Efe"):
            _join(db, _person(db, name), TEST_PLAN_ID_2)

        assert ada.post(f"{PLAN_URL}/owner", json={"user_id": BOLA}).status_code == 409
        members = ada.get(f"{PLAN_URL}/together").json()["members"]
        assert members[1]["take_over"] == "too_many_people"
        assert _roles(db)[ADA] == "owner"

    def test_not_to_themselves_or_a_stranger(self, ada: TestClient, db: Session):
        subscribe(db, BOLA)
        db.commit()
        for user_id in (ADA, BOLA):
            assert ada.post(f"{PLAN_URL}/owner", json={"user_id": user_id}).status_code == 409


class TestLapse:
    def test_members_are_told_once_each_time(self, ada: TestClient, db: Session):
        _join(db, BOLA)
        subscribe(db, ADA, days=-0.5)
        db.commit()

        assert tell_lapsed(db) == 1
        assert tell_lapsed(db) == 0
        assert _told(db, BOLA) == [("plan_lapsed", "Ada's subscription has ended")]
        assert _told(db, ADA) == []

        # They renewed, and it ended again since.
        db.query(Plan).filter_by(id=TEST_PLAN_ID).update(
            {"lapse_told_at": datetime.now(UTC) - timedelta(days=30)}
        )
        db.commit()
        assert tell_lapsed(db) == 1

    def test_not_while_a_renewal_could_still_be_on_its_way(self, ada: TestClient, db: Session):
        _join(db, BOLA)
        subscribe(db, ADA, days=-0.01)
        db.commit()
        assert tell_lapsed(db) == 0

    def test_nobody_to_tell(self, ada: TestClient, db: Session):
        subscribe(db, ADA, days=-1)
        db.commit()
        assert tell_lapsed(db) == 0
        assert db.query(Nudge).count() == 0

    def test_the_list_says_which_plans_are_locked_and_whose_they_are(
        self, ada: TestClient, db: Session
    ):
        _join(db, BOLA)
        _as(BOLA)

        def listed() -> dict[str, tuple[str, bool]]:
            return {p["id"]: (p["owner_name"], p["is_locked"]) for p in ada.get("/plans").json()}

        assert listed() == {TEST_PLAN_ID: ("Ada", False), TEST_PLAN_ID_2: ("Bola", True)}
        subscribe(db, ADA, days=-1)
        db.commit()
        assert listed()[TEST_PLAN_ID] == ("Ada", True)


class TestUpdates:
    @pytest.mark.parametrize("key", [k for k in PUSH_SCREEN if k.startswith("plan_")])
    def test_the_app_can_read_each(self, ada: TestClient, db: Session, key: str):
        """In both voices, from the list the app reads."""
        for language in ("formal", "pidgin"):
            db.query(User).filter_by(id=ADA).update({"nudge_settings": {"language": language}})
            db.commit()
            db.expire_all()
            tell(
                db,
                [ADA],
                key,
                {"plan": "Home", "name": "Bola"},
                plan_id=TEST_PLAN_ID,
                context={"invite_code": "abc"},
            )

        resp = ada.get("/nudges", params={"kind": "update"})

        assert resp.status_code == 200, resp.text
        found = resp.json()["nudges"]
        assert len({n["message"] for n in found}) == 2
        for update in found:
            assert update["trigger_type"] == key
            assert update["context"]["screen"] == PUSH_SCREEN[key]
            assert update["context"]["invite_code"] == "abc"
            assert "{" not in update["title"] + update["message"]


class TestDeletingAnAccount:
    def test_the_plan_goes_to_someone_who_pays(self, ada: TestClient, db: Session):
        """Over someone who has been in it longer, whose plan would lock."""
        chidi = _person(db, "Chidi", pays=True)
        _join(db, BOLA, days_ago=9)
        _join(db, chidi, days_ago=2)
        hers = _account(db, TEST_PLAN_ID, ADA)

        assert erase_plans(db, ADA) == {TEST_PLAN_ID: chidi}
        db.commit()

        assert _roles(db) == {BOLA: "member", chidi: "owner"}
        assert _closed(db, hers)
