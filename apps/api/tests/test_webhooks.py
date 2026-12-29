# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for the webhooks router."""

from __future__ import annotations

from datetime import UTC, datetime
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.transaction import Transaction
from app.models.user import User
from app.services.email_origin import is_from, proven_domains
from tests.conftest import TEST_USER_ID, make_account, make_user, signed_by


class TestBankAlertWebhook:
    def test_missing_secret_rejected(self, client: TestClient, db: Session):
        make_user(db)
        with patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", "test-webhook-secret"):
            resp = client.post(
                "/webhooks/bank-alerts",
                json={"from": "test@bank.com", "subject": "Alert", "body_text": "Debit"},
            )
        # Should reject without the secret header
        assert resp.status_code in (401, 403, 422)

    def test_invalid_secret_rejected(self, client: TestClient, db: Session):
        make_user(db)
        with patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", "correct-secret"):
            resp = client.post(
                "/webhooks/bank-alerts",
                json={"from": "test@bank.com", "subject": "Alert", "body_text": "Debit"},
                headers={"X-MoniMata-Secret": "wrong-secret"},
            )
        assert resp.status_code in (401, 403)


GMAIL_LINK = "https://mail.google.com/mail/vf-abc123"


def _alert() -> str:
    return (
        "Your transfer of *₦1,500.00* is successful\n"
        "Your available balance is *₦8,500.00*\n"
        "Transaction No.: *REF1*\n"
        f"Transaction Date: *{datetime.now(UTC):%b %dth, %Y %H:%M:%S}*\n"
        "Name: *POS Transfer-SADE OKOYE*\n"
        "Bank: *Access Bank*\n"
    )


class TestWhoSentIt:
    """Knowing a user's Forwarding Address isn't enough to add a transaction."""

    @pytest.fixture(autouse=True)
    def account(self, db: Session) -> None:
        make_user(db)
        make_account(db, bank_slug="opay")
        db.get(User, TEST_USER_ID).email = "Ada.Obi@gmail.com"  # type: ignore[union-attr]
        db.commit()

    @pytest.fixture
    def sentry(self):
        with patch("sentry_sdk.capture_message") as message:
            yield message

    def _send(self, client: TestClient, **email: object) -> dict:
        with patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", "s3cret"):
            resp = client.post(
                "/webhooks/bank-alerts",
                json={
                    "to": f"testuser-{TEST_USER_ID[:8]}@monimata.ng",
                    "subject": "Transaction alert",
                    "body": _alert(),
                    **email,
                },
                headers={"X-MoniMata-Secret": "s3cret"},
            )
        assert resp.status_code == 200, resp.text
        return resp.json()

    def test_an_alert_the_bank_signed_counts(
        self, client: TestClient, db: Session, sentry: MagicMock
    ):
        sent = self._send(
            client,
            **{"from": "no-reply@opay-nigeria.com"},
            authentication=signed_by("opay-nigeria.com", "mailer.example"),
        )
        assert sent["status"] == "ok"
        assert db.query(Transaction).count() == 1
        sentry.assert_not_called()

    @pytest.mark.parametrize(
        ("sender", "authentication"),
        [
            # No signature, and one that didn't fit.
            ("no-reply@opay-nigeria.com", "mx.cloudflare.net; dkim=none; spf=pass"),
            ("no-reply@opay-nigeria.com", "mx.cloudflare.net; dkim=fail header.d=opay-nigeria.com"),
            # Signed, by someone else.
            ("no-reply@opay-nigeria.com", signed_by("example.com")),
            ("no-reply@opay-nigeria.com", signed_by("opay-nigeria.com.example.com")),
            ("no-reply@opay-nigeria.com", signed_by("notopay-nigeria.com")),
            # A result the email brought with it.
            ("no-reply@opay-nigeria.com", "example.com; dkim=pass header.d=opay-nigeria.com"),
            ("no-reply@opay-nigeria.com", None),
            # Forwarded by hand, from an address that isn't the user's.
            ("someone@gmail.com", signed_by("gmail.com")),
            # The user's own address, on an email their mail service didn't sign.
            ("ada.obi@gmail.com", signed_by("example.com")),
        ],
    )
    def test_anything_else_is_dropped(
        self,
        client: TestClient,
        db: Session,
        sentry: MagicMock,
        sender: str,
        authentication: str | None,
    ):
        sent = self._send(client, **{"from": sender}, authentication=authentication)
        assert sent == {"status": "skipped", "reason": "not_genuine"}
        assert db.query(Transaction).count() == 0

    def test_a_banks_unsigned_alert_is_reported_without_what_it_says(
        self, client: TestClient, sentry: MagicMock
    ):
        with patch("sentry_sdk.set_context") as context:
            self._send(
                client, **{"from": "x@opay-nigeria.com"}, authentication=signed_by("example.com")
            )
            context.assert_called_once_with("alert_details", {"bank": "opay", "signed": True})
        sentry.assert_called_once()

        self._send(client, **{"from": "x@example.com"}, authentication=signed_by("example.com"))
        sentry.assert_called_once()

    def test_a_dropped_statement_is_not_read(self, client: TestClient, sentry: MagicMock):
        with patch("app.services.webhook.open_statement") as opened:
            sent = self._send(
                client,
                **{"from": "no-reply@opay-nigeria.com"},
                authentication=signed_by("example.com"),
                attachments=[{"mimeType": "application/pdf", "content": "JVBERi0xLjQ="}],
            )
        assert sent["reason"] == "not_genuine"
        opened.assert_not_called()

    def test_one_the_user_forwarded_by_hand_counts(self, client: TestClient, db: Session):
        # Gmail ignores the dots, and writes the address as it was made.
        sent = self._send(
            client, **{"from": "adaobi@gmail.com"}, authentication=signed_by("gmail.com")
        )
        assert sent["status"] == "ok"
        assert db.query(Transaction).count() == 1

    @pytest.mark.parametrize(
        ("sender", "authentication", "reason"),
        [
            (
                "forwarding-noreply@google.com",
                "mx.cloudflare.net; dmarc=pass header.from=google.com policy.dmarc=reject",
                "gmail_verification_forwarded",
            ),
            ("forwarding-noreply@google.com", signed_by("example.com"), "not_genuine"),
            # Google signs what others write too, such as a note on a shared file.
            ("drive-shares-noreply@google.com", signed_by("google.com"), "not_genuine"),
        ],
    )
    def test_only_gmails_own_link_is_sent_on(
        self, client: TestClient, sender: str, authentication: str, reason: str
    ):
        with patch("app.services.webhook.send_email", return_value=True) as sent:
            answer = self._send(
                client,
                **{"from": sender},
                authentication=authentication,
                body=f"ada@gmail.com has requested to automatically forward mail.\n{GMAIL_LINK}",
            )
        assert answer["reason"] == reason
        if reason == "gmail_verification_forwarded":
            sent.assert_called_once_with(
                "ada@gmail.com",
                "forwarding-setup",
                ADDRESS=f"testuser-{TEST_USER_ID[:8]}@monimata.ng",
                LINK=GMAIL_LINK,
            )
        else:
            sent.assert_not_called()


class TestProvenDomains:
    def test_each_signature_and_a_genuine_sender_count(self):
        assert proven_domains(
            "mx.cloudflare.net; dkim=pass header.d=Bank.example header.s=s1 header.b=a+/=;"
            " dkim=fail header.d=other.example; dmarc=pass header.from=sender.example"
            " policy.dmarc=none; spf=pass (mx.cloudflare.net: 192.0.2.1 is allowed)"
            " smtp.mailfrom=ada@mail.example"
        ) == {"bank.example", "sender.example"}

    @pytest.mark.parametrize(
        "written",
        [
            # What a sender can put in its own address, or in the names it signs with.
            r'spf=pass smtp.mailfrom="x; dkim=pass header.d=bank.example; y"@evil.example',
            r'spf=pass smtp.mailfrom="x\"; dkim=pass header.d=bank.example; y"@evil.example',
            "spf=none (a (b; dkim=pass header.d=bank.example; c) d)",
            "spf=none (a; dkim=pass header.d=bank.example",
            'spf=none "a; dkim=pass header.d=bank.example',
            "dkim=pass header.d=evil.example header.s=x header.d=bank.example",
            "dkim=pass header.i=@bank.example",
            "spf=pass smtp.mailfrom=bank.example",
        ],
    )
    def test_what_the_sender_wrote_is_no_proof(self, written: str):
        assert "bank.example" not in proven_domains(f"mx.cloudflare.net; {written}")

    @pytest.mark.parametrize(
        "results",
        [
            None,
            "",
            ";",
            "mx.cloudflare.net",
            "mx.cloudflare.net.evil.example; dkim=pass header.d=a.b",
        ],
    )
    def test_nothing_is_proven_without_cloudflares_word(self, results: str | None):
        assert proven_domains(results) == frozenset()


@pytest.mark.parametrize(
    ("sender", "same"),
    [
        ("ADA.OBI+bank@googlemail.com", True),
        ("ada.obi@example.com", False),
        ("ada.obii@gmail.com", False),
        ("", False),
    ],
)
def test_a_gmail_address_is_one_mailbox_however_written(sender: str, same: bool):
    proven = frozenset({"gmail.com", "googlemail.com", "example.com"})
    assert is_from("adaobi@gmail.com", sender, proven) is same


def test_dots_count_outside_gmail():
    assert not is_from("ada.obi@example.com", "adaobi@example.com", frozenset({"example.com"}))
