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
The starter plan built from the onboarding questionnaire.

The app shows the template before the user has an account (``POST
/plan-templates``) and the plan is created from the same answers after sign-up
(``POST /plans``), so both go through ``build_template``: what the user saw is
what they get.

Every plan starts with the essentials; each answer adds the categories it
implies. A category two answers ask for appears once.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import TypeVar

from app.services.categorization.kinds import (
    BILLS,
    DEBT,
    EVERYDAY,
    FAMILY,
    FUN,
    KINDS,
    SAVINGS,
)
from app.services.categorization.kinds import CategoryKind as Kind

E = TypeVar("E", bound=StrEnum)


class HeardFrom(StrEnum):
    friend_or_family = "friend_or_family"
    instagram = "instagram"
    tiktok = "tiktok"
    x = "x"
    youtube = "youtube"
    podcast = "podcast"
    other = "other"


class Goal(StrEnum):
    paycheck_to_paycheck = "paycheck_to_paycheck"
    pay_off_debt = "pay_off_debt"
    save_for_something_big = "save_for_something_big"
    less_money_stress = "less_money_stress"
    guilt_free_spending = "guilt_free_spending"


class Household(StrEnum):
    just_me = "just_me"
    partner = "partner"
    children = "children"
    family_support = "family_support"
    pets = "pets"


class Debt(StrEnum):
    car_loan = "car_loan"
    student_loan = "student_loan"
    credit_card = "credit_card"
    personal_loan = "personal_loan"
    owed_to_family = "owed_to_family"
    none = "none"


class Transport(StrEnum):
    own_car = "own_car"
    ride_hailing = "ride_hailing"
    bus = "bus"
    keke_or_okada = "keke_or_okada"
    train = "train"
    walk = "walk"


class Fun(StrEnum):
    eating_out = "eating_out"
    owambe = "owambe"
    travel = "travel"
    gifts = "gifts"
    streaming = "streaming"
    gaming = "gaming"
    hobbies = "hobbies"
    hair_and_beauty = "hair_and_beauty"
    fashion = "fashion"
    gym = "gym"


@dataclass(frozen=True)
class TemplateCategory:
    name: str
    emoji: str
    kind: Kind


@dataclass
class TemplateGroup:
    name: str
    categories: list[TemplateCategory] = field(default_factory=list)


# Groups in the order the plan shows them.
GROUP_ORDER = [BILLS, EVERYDAY, FAMILY, DEBT, SAVINGS, FUN]

ESSENTIALS = [Kind.rent, Kind.electricity, Kind.internet, Kind.bank_charges, Kind.groceries]

TRANSPORT: dict[Transport, list[Kind]] = {
    Transport.own_car: [Kind.fuel, Kind.car_maintenance],
    Transport.ride_hailing: [Kind.ride_hailing],
    Transport.bus: [Kind.transport],
    Transport.keke_or_okada: [Kind.transport],
    Transport.train: [Kind.transport],
    Transport.walk: [],
}

HOUSEHOLD: dict[Household, list[Kind]] = {
    Household.just_me: [],
    Household.partner: [Kind.date_night],
    Household.children: [Kind.school_fees, Kind.kids],
    Household.family_support: [Kind.family_support],
    Household.pets: [Kind.pet_care],
}

DEBTS: dict[Debt, list[Kind]] = {
    Debt.car_loan: [Kind.car_loan],
    Debt.student_loan: [Kind.student_loan],
    Debt.credit_card: [Kind.credit_card],
    Debt.personal_loan: [Kind.personal_loan],
    Debt.owed_to_family: [Kind.owed_to_family],
    Debt.none: [],
}

GOALS: dict[Goal, list[Kind]] = {
    Goal.paycheck_to_paycheck: [Kind.emergency_fund],
    Goal.pay_off_debt: [],  # the debt question adds a category per debt
    Goal.save_for_something_big: [Kind.something_big],
    Goal.less_money_stress: [Kind.emergency_fund],
    Goal.guilt_free_spending: [Kind.guilt_free],
}

FUN_CATEGORIES: dict[Fun, Kind] = {
    Fun.eating_out: Kind.eating_out,
    Fun.owambe: Kind.events,
    Fun.travel: Kind.travel,
    Fun.gifts: Kind.gifts,
    Fun.streaming: Kind.streaming,
    Fun.gaming: Kind.gaming,
    Fun.hobbies: Kind.hobbies,
    Fun.hair_and_beauty: Kind.beauty,
    Fun.fashion: Kind.fashion,
    Fun.gym: Kind.gym,
}


def _picked(options: type[E], answers: list[E]) -> list[E]:
    """The answers given, in the order the question lists its options."""
    return [option for option in options if option in answers]


def build_template(
    *,
    goals: list[Goal],
    household: list[Household],
    debts: list[Debt],
    transport: list[Transport],
    fun: list[Fun],
) -> list[TemplateGroup]:
    """The starter plan's groups and categories for these answers.

    Answers are applied in the questionnaire's option order, whatever order
    they arrive in, so the same answers always give the same plan. Groups
    left empty are dropped.
    """
    kinds: list[Kind] = [
        *ESSENTIALS,
        *(k for t in _picked(Transport, transport) for k in TRANSPORT[t]),
        *(k for h in _picked(Household, household) for k in HOUSEHOLD[h]),
        *(k for d in _picked(Debt, debts) for k in DEBTS[d]),
        *(k for goal in _picked(Goal, goals) for k in GOALS[goal]),
        *(FUN_CATEGORIES[f] for f in _picked(Fun, fun)),
    ]
    groups = {name: TemplateGroup(name) for name in GROUP_ORDER}
    for kind in dict.fromkeys(kinds):  # two answers can ask for the same one
        info = KINDS[kind]
        groups[info.group].categories.append(TemplateCategory(info.name, info.emoji, kind))
    return [g for g in groups.values() if g.categories]
