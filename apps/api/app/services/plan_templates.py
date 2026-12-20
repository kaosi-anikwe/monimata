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


@dataclass
class TemplateGroup:
    name: str
    categories: list[TemplateCategory] = field(default_factory=list)


def _c(emoji: str, name: str) -> TemplateCategory:
    return TemplateCategory(name=name, emoji=emoji)


# Groups in the order the plan shows them.
BILLS, EVERYDAY, FAMILY, DEBT, SAVINGS, FUN = (
    "Bills",
    "Everyday",
    "Family",
    "Debt",
    "Savings",
    "Fun",
)
GROUP_ORDER = [BILLS, EVERYDAY, FAMILY, DEBT, SAVINGS, FUN]

ESSENTIALS: list[tuple[str, TemplateCategory]] = [
    (BILLS, _c("🏠", "Rent")),
    (BILLS, _c("💡", "Electricity")),
    (BILLS, _c("📶", "Internet & data")),
    (EVERYDAY, _c("🛒", "Groceries")),
]

TRANSPORT: dict[Transport, list[TemplateCategory]] = {
    Transport.own_car: [_c("⛽", "Fuel"), _c("🔧", "Car maintenance")],
    Transport.ride_hailing: [_c("🚕", "Bolt or Uber")],
    Transport.bus: [_c("🚌", "Transport")],
    Transport.keke_or_okada: [_c("🚌", "Transport")],
    Transport.train: [_c("🚌", "Transport")],
    Transport.walk: [],
}

HOUSEHOLD: dict[Household, list[TemplateCategory]] = {
    Household.just_me: [],
    Household.partner: [_c("💞", "Date night")],
    Household.children: [_c("🎒", "School fees"), _c("🧸", "Kids")],
    Household.family_support: [_c("👪", "Family support")],
    Household.pets: [_c("🐾", "Pet care")],
}

DEBTS: dict[Debt, list[TemplateCategory]] = {
    Debt.car_loan: [_c("🚗", "Car loan")],
    Debt.student_loan: [_c("🎓", "Student loan")],
    Debt.credit_card: [_c("💳", "Credit card")],
    Debt.personal_loan: [_c("📱", "Personal loan")],
    Debt.owed_to_family: [_c("🤝", "Money owed to family")],
    Debt.none: [],
}

GOALS: dict[Goal, list[tuple[str, TemplateCategory]]] = {
    Goal.paycheck_to_paycheck: [(SAVINGS, _c("🛟", "Emergency fund"))],
    Goal.pay_off_debt: [],  # the debt question adds a category per debt
    Goal.save_for_something_big: [(SAVINGS, _c("🎯", "Something big"))],
    Goal.less_money_stress: [(SAVINGS, _c("🛟", "Emergency fund"))],
    Goal.guilt_free_spending: [(FUN, _c("🛍️", "Guilt-free spending"))],
}

FUN_CATEGORIES: dict[Fun, TemplateCategory] = {
    Fun.eating_out: _c("🍲", "Eating out"),
    Fun.owambe: _c("🎊", "Owambe & events"),
    Fun.travel: _c("✈️", "Travel"),
    Fun.gifts: _c("🎁", "Gifts"),
    Fun.streaming: _c("📺", "Streaming"),
    Fun.gaming: _c("🎮", "Gaming"),
    Fun.hobbies: _c("🎨", "Hobbies"),
    Fun.hair_and_beauty: _c("💅", "Hair & beauty"),
    Fun.fashion: _c("👗", "Fashion"),
    Fun.gym: _c("🏋️", "Gym"),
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
    groups = {name: TemplateGroup(name) for name in GROUP_ORDER}

    def add(group: str, category: TemplateCategory) -> None:
        if all(c.name != category.name for g in groups.values() for c in g.categories):
            groups[group].categories.append(category)

    for group, category in ESSENTIALS:
        add(group, category)
    for t in _picked(Transport, transport):
        for category in TRANSPORT[t]:
            add(EVERYDAY, category)
    for h in _picked(Household, household):
        for category in HOUSEHOLD[h]:
            add(FAMILY, category)
    for d in _picked(Debt, debts):
        for category in DEBTS[d]:
            add(DEBT, category)
    for goal in _picked(Goal, goals):
        for group, category in GOALS[goal]:
            add(group, category)
    for f in _picked(Fun, fun):
        add(FUN, FUN_CATEGORIES[f])

    return [g for g in groups.values() if g.categories]
