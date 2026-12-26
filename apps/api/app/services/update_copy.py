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
operational messages about bank alerts, statements, receipts and the user's AI
key, in the user's voice.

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
    "receipt_duplicate": "Already in your plan",
    "shared_unreadable": "Couldn't read that file",
    "shared_no_account": "Account not in your plan",
    "shared_closed": "That account is closed",
    "shared_no_access": "Your subscription has ended",
    "ai_key_refused": "Your AI key stopped working",
    "ai_key_no_credit": "Your AI account is out of credit",
    "alert_held": "Alert waiting for an account",
    "alert_held_closed": "Alert for a closed account",
    "alerts_quiet": "Bank alerts have gone quiet",
    "plan_invited": "{name} wants to share {plan} with you",
    "plan_joined": "{name} joined {plan}",
    "plan_left": "{name} left {plan}",
    "plan_removed": "You're no longer in {plan}",
    "plan_yours": "{plan} is yours now",
    "plan_inherited": "{plan} is yours now",
    "plan_owner": "{name} owns {plan} now",
    "plan_lapsed": "{name}'s subscription has ended",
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
    "receipt_duplicate": {
        "formal": "The {amount} on that receipt is already here.",
        "pidgin": "The {amount} for that receipt don already dey here.",
    },
    # Files shared from another app.
    "shared_unreadable": {
        "formal": "Share the receipt or statement just as your bank made it.",
        "pidgin": "Share the receipt or statement as your bank take make am.",
    },
    "shared_no_account": {
        "formal": "That {kind} is for another account. Add it, then share the {kind} again.",
        "pidgin": "That {kind} na for another account. Add am, then share the {kind} again.",
    },
    "shared_closed": {
        "formal": "{account} is closed. Reopen it, then share the {kind} again.",
        "pidgin": "{account} don close. Open am again, then share the {kind} again.",
    },
    "shared_no_access": {
        "formal": "The file you shared wasn't added. Renew, then share it again.",
        "pidgin": "We no add the file wey you share. Renew, then share am again.",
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
    # Who shares a plan.
    "plan_invited": {
        "formal": "See what it is, then join.",
        "pidgin": "Check am first, then join.",
    },
    "plan_joined": {
        "formal": "They can see and change everything in it.",
        "pidgin": "Dem fit see and change everything wey dey inside.",
    },
    "plan_left": {
        "formal": "The accounts they added are closed there. Their transactions stay.",
        "pidgin": "The accounts wey dem add don close there. Their transactions still dey.",
    },
    "plan_removed": {
        "formal": (
            "{name} removed you. The accounts you added are closed there, so you can add "
            "them to a plan of your own."
        ),
        "pidgin": (
            "{name} don remove you. The accounts wey you add don close there, so you fit "
            "add dem to your own plan."
        ),
    },
    "plan_yours": {
        "formal": "{name} handed it over. Your subscription covers everyone in it.",
        "pidgin": "{name} don hand am over. Your subscription cover everybody inside.",
    },
    "plan_inherited": {
        "formal": (
            "{name} deleted their MoniMata account. Your subscription keeps the plan open "
            "for everyone in it."
        ),
        "pidgin": (
            "{name} don delete their MoniMata account. Na your subscription go keep the "
            "plan open for everybody inside."
        ),
    },
    "plan_owner": {
        "formal": "Their subscription keeps it open for everyone in it.",
        "pidgin": "Na their subscription dey keep am open for everybody inside.",
    },
    "plan_lapsed": {
        "formal": (
            "So {plan} is locked for everyone in it. {name} can renew, or hand it over to "
            "someone who has a subscription. You can still export it."
        ),
        "pidgin": (
            "So {plan} don lock for everybody inside. {name} fit renew, or hand am over to "
            "person wey get subscription. You still fit export am."
        ),
    },
    "ai_key_refused": {
        "formal": "{provider} no longer accepts it. Add a new one to carry on.",
        "pidgin": "{provider} no gree take am again. Add new one make we continue.",
    },
    "ai_key_no_credit": {
        "formal": "Add some with {provider}, and we'll carry on filing with it.",
        "pidgin": "Add small for {provider}, we go continue dey use am file.",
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
    "tx_history": {
        "formal": "From before {account} started, so your plan stays the same.",
        "pidgin": "E don happen before {account} start, so your plan no change.",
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
        "formal": "Review today to keep your {days}-day streak.",
        "pidgin": "Review today, make your {days}-day streak no cut.",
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
