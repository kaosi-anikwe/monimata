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
What MoniMata says in a push about a Transaction, and in an update: the
operational messages about bank alerts, statements, receipts and AI
categorisation, in the user's voice.

Nudges written as rules carry their own templates; these are MoniMata's own.
Amounts arrive already formatted.
"""

from __future__ import annotations

from typing import Literal

Voice = Literal["formal", "pidgin"]
VOICES: tuple[Voice, ...] = ("formal", "pidgin")
DEFAULT_VOICE: Voice = "pidgin"

TITLES: dict[str, str] = {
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
    "statement_processed": {
        "formal": "Your {bank_name} statement: {summary}.",
        "pidgin": "Your {bank_name} statement don enter: {summary}.",
    },
    "statement_processed_adjusted": {
        "formal": (
            "Your {bank_name} statement: {summary}. We updated your reconciliation "
            "adjustment too, so nothing counts twice."
        ),
        "pidgin": (
            "Your {bank_name} statement don enter: {summary}. We don change your "
            "reconciliation adjustment too, so nothing go count two times."
        ),
    },
    "statement_failed": {
        "formal": (
            "We couldn't read your {bank_name} statement. Check that it's the PDF your bank "
            "sent, and that its account is in MoniMata."
        ),
        "pidgin": (
            "We no fit read your {bank_name} statement. Check say na the PDF wey your bank "
            "send, and say the account dey MoniMata."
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


# A Transaction's push. Its title says the amount and who it was with; a phone
# that hides amounts gets the second one.
TRANSACTION_TITLES: dict[str, tuple[str, str]] = {
    "at": ("{amount} at {name}", "Spent at {name}"),
    "to": ("{amount} to {name}", "Sent to {name}"),
    "for": ("{amount} for {name}", "Paid for {name}"),
    "spent": ("{amount} spent", "Money spent"),
    "charge": ("{amount} bank charge", "Bank charge"),
    "withdrawn": ("{amount} withdrawn", "Cash withdrawn"),
    "from": ("{amount} from {name}", "Money in from {name}"),
    "received": ("{amount} received", "Money received"),
    "moved": ("{amount} moved to {name}", "Money moved to {name}"),
}

MESSAGES |= {
    # A Prediction, asking.
    "tx_predicted": {
        "formal": "{category}? {left} left this month.",
        "pidgin": "{category}? {left} remain this month.",
    },
    "tx_predicted_over": {
        "formal": "{category}? It's {left} over this month.",
        "pidgin": "{category}? E don pass by {left} this month.",
    },
    "tx_predicted_hidden": {"formal": "{category}?", "pidgin": "{category}?"},
    # Filed by the user's rule, or a bank charge.
    "tx_filed": {
        "formal": "{category}. {left} left this month.",
        "pidgin": "{category}. {left} remain this month.",
    },
    "tx_filed_over": {
        "formal": "{category}. It's {left} over this month.",
        "pidgin": "{category}. E don pass by {left} this month.",
    },
    "tx_filed_hidden": {"formal": "{category}.", "pidgin": "{category}."},
    "tx_no_category": {
        "formal": "Which category is this?",
        "pidgin": "Which category be this?",
    },
    "tx_split": {
        "formal": "Split between {n} categories.",
        "pidgin": "We share am into {n} categories.",
    },
    "tx_income": {
        "formal": "You have {ready} ready to assign.",
        "pidgin": "You get {ready} wey ready to assign.",
    },
    "tx_income_hidden": {
        "formal": "It's in Ready to Assign.",
        "pidgin": "E dey Ready to Assign.",
    },
    "tx_refund_predicted": {
        "formal": "A refund to {category}?",
        "pidgin": "Na refund to {category}?",
    },
    "tx_refund_filed": {
        "formal": "A refund to {category}.",
        "pidgin": "Na refund to {category}.",
    },
    "tx_transferred": {"formal": "From {account}.", "pidgin": "E comot from {account}."},
    # Questions only Review can put.
    "tx_ask_refund": {
        "formal": "Is this income or a refund?",
        "pidgin": "Na income abi na refund?",
    },
    "tx_ask_transfer": {
        "formal": "Did this move between your accounts?",
        "pidgin": "This one move between your accounts?",
    },
    "tx_ask_duplicate": {
        "formal": "Is this the same as one you already have?",
        "pidgin": "This one na the same one wey you don get before?",
    },
    # Before any of these, when MoniMata recorded it.
    "tx_repeat": {
        "formal": "It repeats, so we added it. ",
        "pidgin": "E dey repeat, so we add am. ",
    },
    # The morning after.
    "tx_overnight_waiting": {
        "formal": "{n} to review.",
        "pidgin": "{n} dey wait for review.",
    },
    "tx_overnight_filed": {
        "formal": "All filed. Nothing to review.",
        "pidgin": "We don file all. Nothing to review.",
    },
    "review_waiting": {
        "formal": "Check where they're filed, so your plan stays right.",
        "pidgin": "Check where we put dem, make your plan dey correct.",
    },
    "review_waiting_one": {
        "formal": "Check where it's filed, so your plan stays right.",
        "pidgin": "Check where we put am, make your plan dey correct.",
    },
    "review_waiting_streak": {
        "formal": "Reviewing one is enough to keep your {days}-day streak.",
        "pidgin": "Review just one, make your {days}-day streak no cut.",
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
