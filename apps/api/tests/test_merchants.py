# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The merchant list: which merchants it finds, and what a row shows."""

from __future__ import annotations

import pytest
from sqlalchemy.orm import Session

from app.models.transaction import Transaction
from app.services.categorization import merchant_name, merchants_in
from tests.conftest import TEST_PLAN_ID, make_account, make_transaction, make_user


@pytest.mark.parametrize(
    ("text", "name"),
    [
        ("KFC LEKKI", "KFC"),
        ("shoprite ikeja 003", "Shoprite"),
        ("TANTALIZERS NIG", "Tantalizers"),
        ("jumia food order", "Jumia Food"),  # before Jumia
        ("DSTV2 subscription", "DStv"),
        ("Gloria Okafor", None),  # not Glo
        ("Private Lounge", None),  # not VAT
        ("Airtime", None),  # a kind of thing, not a merchant
    ],
)
def test_merchant_name(text: str, name: str | None) -> None:
    assert merchant_name(text) == name


def test_the_most_specific_merchant_comes_first() -> None:
    assert [m.kind for m in merchants_in("uber eats lagos")] == ["eating_out", "ride_hailing"]


def test_rows_show_the_merchant_but_not_one_from_a_note(db: Session) -> None:
    make_user(db)
    account = make_account(db, bank_slug="firstbank")

    def shown(narration: str, source: str = "bank_alert") -> str:
        tx = make_transaction(db, TEST_PLAN_ID, account, narration=narration, source=source)
        return db.get(Transaction, tx).display_name  # type: ignore[union-attr]

    assert shown("POS TRAN-T KFC LEKKI 003/LA/NG/09102025") == "KFC"
    assert shown("FBNMOBILE:ETIM MERCY O/Netflix") == "Etim Mercy O · Netflix"
    # What the user typed stays as typed.
    assert shown("kfc with Ada", "manual") == "kfc with Ada"
