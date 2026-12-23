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

"""
What MoniMata says in an update: the operational messages about bank alerts,
statements, receipts and AI categorisation, in the user's voice.

Nudges written as rules carry their own templates; these are MoniMata's own.
Amounts arrive already formatted.
"""

from __future__ import annotations

from typing import Literal

Voice = Literal["formal", "pidgin"]
VOICES: tuple[Voice, ...] = ("formal", "pidgin")
DEFAULT_VOICE: Voice = "pidgin"

TITLES: dict[str, str] = {
    "transaction_received_credit": "Credit alert",
    "transaction_received_debit": "Debit alert",
    "statement_received": "Statement received",
    "statement_processed": "Statement imported",
    "statement_failed": "Statement not imported",
    "receipt_received": "Receipt received",
    "receipt_processed": "Receipt imported",
    "receipt_duplicate": "Already recorded",
    "receipt_failed": "Receipt not imported",
    "ai_credential_invalid": "AI categorising paused",
    "llm_categorization_failed": "AI categorising failed",
    "llm_categorization_complete": "AI categorising done",
    "alert_held": "Alert waiting for an account",
    "alert_held_closed": "Alert for a closed account",
    "alerts_quiet": "Bank alerts have gone quiet",
}

MESSAGES: dict[str, dict[Voice, str]] = {
    "transaction_received_credit": {
        "formal": "{amount} was credited to your account: {narration}. Balance: {balance}.",
        "pidgin": "{amount} don enter your account: {narration}. Balance na {balance}.",
    },
    "transaction_received_debit": {
        "formal": "{amount} was debited from your account: {narration}. Balance: {balance}.",
        "pidgin": "{amount} don comot from your account: {narration}. Balance na {balance}.",
    },
    "statement_received": {
        "formal": "Your {bank_name} statement arrived. We're importing its transactions now.",
        "pidgin": "Your {bank_name} statement don land. We dey import the transactions now.",
    },
    "statement_processed": {
        "formal": (
            "Imported {imported} new transactions from your {bank_name} statement "
            "and updated {updated}."
        ),
        "pidgin": (
            "We don bring in {imported} new transactions from your {bank_name} statement, "
            "and update {updated}."
        ),
    },
    "statement_failed": {
        "formal": (
            "We couldn't read your {bank_name} statement. "
            "Download a fresh copy from your bank's app and try again."
        ),
        "pidgin": (
            "We no fit read your {bank_name} statement. "
            "Download fresh copy from your bank app, then try again."
        ),
    },
    "receipt_received": {
        "formal": "Your {bank_name} receipt arrived. We're importing it now.",
        "pidgin": "Your {bank_name} receipt don land. We dey import am now.",
    },
    "receipt_processed": {
        "formal": "Recorded the {amount} {direction} from your {bank_name} receipt.",
        "pidgin": "We don record the {amount} {direction} from your {bank_name} receipt.",
    },
    "receipt_duplicate": {
        "formal": "That {amount} {bank_name} transaction is already in your records.",
        "pidgin": "That {amount} {bank_name} transaction don already dey your records.",
    },
    "receipt_failed_unrecognised": {
        "formal": (
            "We couldn't recognise this receipt. "
            "Upload a clear, unedited photo or PDF of your bank's receipt."
        ),
        "pidgin": (
            "We no fit recognise this receipt. "
            "Upload clear photo or PDF of your bank receipt wey nobody edit."
        ),
    },
    "receipt_failed_no_account": {
        "formal": (
            "This is a {bank_name} receipt, but you have no {bank_name} account in MoniMata. "
            "Add the account, then upload it again."
        ),
        "pidgin": (
            "This na {bank_name} receipt, but you never add your {bank_name} account "
            "for MoniMata. Add am, then upload am again."
        ),
    },
    "receipt_failed_parse_failed": {
        "formal": (
            "We found a {bank_name} receipt but couldn't read its details. "
            "Try a clearer photo, or the receipt as a PDF."
        ),
        "pidgin": (
            "We see say na {bank_name} receipt, but we no fit read the details. "
            "Try clearer photo, or send am as PDF."
        ),
    },
    "alert_held_unknown": {
        "formal": (
            "We got a {bank_name} alert for {account}, which isn't in MoniMata. "
            "Add the account and we'll bring it in."
        ),
        "pidgin": (
            "We see {bank_name} alert for {account}, but you never add am for MoniMata. "
            "Add the account make we bring am in."
        ),
    },
    "alert_held_ambiguous": {
        "formal": (
            "We got a {bank_name} alert that could belong to more than one of your "
            "accounts. Tell us which one."
        ),
        "pidgin": (
            "We see {bank_name} alert wey fit be for more than one of your accounts. "
            "Tell us which one."
        ),
    },
    "alert_held_closed": {
        "formal": "We got an alert for {account}, which you closed. Reopen it to bring it in.",
        "pidgin": "Alert land for {account}, but you don close am. Reopen am make we bring am in.",
    },
    "alerts_quiet": {
        "formal": (
            "No alerts from {account} for {days} days. Check that Gmail is still forwarding them."
        ),
        "pidgin": (
            "{account} never send alert for {days} days. Check say Gmail still dey forward am."
        ),
    },
    "ai_credential_invalid": {
        "formal": "Your AI API key is invalid or out of credit. Update it to carry on.",
        "pidgin": "Your AI API key no dey work again, or the credit don finish. Update am.",
    },
    "llm_categorization_failed": {
        "formal": "Your AI provider turned the request down (HTTP {status}). Check your API key.",
        "pidgin": "Your AI provider reject the request (HTTP {status}). Check your API key.",
    },
    "llm_categorization_gave_up": {
        "formal": (
            "AI categorising kept failing, so we stopped. "
            "Your transactions are still waiting for review."
        ),
        "pidgin": (
            "AI categorising no gree work after many tries, so we stop am. "
            "Your transactions still dey wait for review."
        ),
    },
    "llm_categorization_complete": {
        "formal": "Categorised {success} of {total} transactions with {provider}.",
        "pidgin": "We don categorise {success} out of {total} transactions with {provider}.",
    },
    "llm_categorization_unmatched": {
        "formal": " {failed} couldn't be matched and are still waiting for review.",
        "pidgin": " {failed} no match, dem still dey wait for review.",
    },
}


def voice_of(nudge_settings: dict | None) -> Voice:
    """The voice the user picked in their nudge settings."""
    value = (nudge_settings or {}).get("language", DEFAULT_VOICE)
    return value if value in VOICES else DEFAULT_VOICE


def say(key: str, voice: Voice, **values: object) -> str:
    """The message ``key`` in ``voice``, filled in with ``values``."""
    return MESSAGES[key][voice].format(**values)


def pick_template(tmpls: dict | list, voice: Voice) -> list[str]:
    """A rule's templates in ``voice``. Pidgin is optional and falls back to
    the formal ones; a plain list (rules written before templates had voices) is formal."""
    if isinstance(tmpls, list):
        return tmpls
    return tmpls.get(voice) or tmpls.get("formal") or []
