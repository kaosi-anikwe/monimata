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

"""Category Kinds: what a Category from a plan template is for.

A Category keeps its kind when the user renames it, so MoniMata can file KFC
under "Eating out" whatever the user calls that. The plan templates, the
merchant list and the keyword rules all speak in kinds. A Plan has at most one
Category of each.

When a Plan has none of the kind a Merchant needs, Review offers to add it,
with the name, emoji and group given here.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import TypeVar

C = TypeVar("C")

# The templates' groups.
BILLS, EVERYDAY, FAMILY, DEBT, SAVINGS, FUN = (
    "Bills",
    "Everyday",
    "Family",
    "Debt",
    "Savings",
    "Fun",
)


class CategoryKind(StrEnum):
    rent = "rent"
    electricity = "electricity"
    internet = "internet"
    bank_charges = "bank_charges"
    utilities = "utilities"
    groceries = "groceries"
    fuel = "fuel"
    car_maintenance = "car_maintenance"
    ride_hailing = "ride_hailing"
    transport = "transport"
    health = "health"
    shopping = "shopping"
    date_night = "date_night"
    school_fees = "school_fees"
    kids = "kids"
    family_support = "family_support"
    pet_care = "pet_care"
    car_loan = "car_loan"
    student_loan = "student_loan"
    credit_card = "credit_card"
    personal_loan = "personal_loan"
    owed_to_family = "owed_to_family"
    emergency_fund = "emergency_fund"
    something_big = "something_big"
    investments = "investments"
    guilt_free = "guilt_free"
    eating_out = "eating_out"
    events = "events"
    travel = "travel"
    gifts = "gifts"
    streaming = "streaming"
    gaming = "gaming"
    hobbies = "hobbies"
    beauty = "beauty"
    fashion = "fashion"
    gym = "gym"
    betting = "betting"


@dataclass(frozen=True)
class KindInfo:
    name: str
    emoji: str
    group: str


KINDS: dict[CategoryKind, KindInfo] = {
    CategoryKind.rent: KindInfo("Rent", "🏠", BILLS),
    CategoryKind.electricity: KindInfo("Electricity", "💡", BILLS),
    CategoryKind.internet: KindInfo("Internet & data", "📶", BILLS),
    CategoryKind.bank_charges: KindInfo("Bank charges", "🏦", BILLS),
    CategoryKind.utilities: KindInfo("Water & waste", "🚰", BILLS),
    CategoryKind.groceries: KindInfo("Groceries", "🛒", EVERYDAY),
    CategoryKind.fuel: KindInfo("Fuel", "⛽", EVERYDAY),
    CategoryKind.car_maintenance: KindInfo("Car maintenance", "🔧", EVERYDAY),
    CategoryKind.ride_hailing: KindInfo("Bolt or Uber", "🚕", EVERYDAY),
    CategoryKind.transport: KindInfo("Transport", "🚌", EVERYDAY),
    CategoryKind.health: KindInfo("Health", "🩺", EVERYDAY),
    CategoryKind.shopping: KindInfo("Shopping", "📦", EVERYDAY),
    CategoryKind.date_night: KindInfo("Date night", "💞", FAMILY),
    CategoryKind.school_fees: KindInfo("School fees", "🎒", FAMILY),
    CategoryKind.kids: KindInfo("Kids", "🧸", FAMILY),
    CategoryKind.family_support: KindInfo("Family support", "👪", FAMILY),
    CategoryKind.pet_care: KindInfo("Pet care", "🐾", FAMILY),
    CategoryKind.car_loan: KindInfo("Car loan", "🚗", DEBT),
    CategoryKind.student_loan: KindInfo("Student loan", "🎓", DEBT),
    CategoryKind.credit_card: KindInfo("Credit card", "💳", DEBT),
    CategoryKind.personal_loan: KindInfo("Personal loan", "📱", DEBT),
    CategoryKind.owed_to_family: KindInfo("Money owed to family", "🤝", DEBT),
    CategoryKind.emergency_fund: KindInfo("Emergency fund", "🛟", SAVINGS),
    CategoryKind.something_big: KindInfo("Something big", "🎯", SAVINGS),
    CategoryKind.investments: KindInfo("Savings & investments", "🌱", SAVINGS),
    CategoryKind.guilt_free: KindInfo("Guilt-free spending", "🛍️", FUN),
    CategoryKind.eating_out: KindInfo("Eating out", "🍲", FUN),
    CategoryKind.events: KindInfo("Owambe & events", "🎊", FUN),
    CategoryKind.travel: KindInfo("Travel", "✈️", FUN),
    CategoryKind.gifts: KindInfo("Gifts", "🎁", FUN),
    CategoryKind.streaming: KindInfo("Streaming", "📺", FUN),
    CategoryKind.gaming: KindInfo("Gaming", "🎮", FUN),
    CategoryKind.hobbies: KindInfo("Hobbies", "🎨", FUN),
    CategoryKind.beauty: KindInfo("Hair & beauty", "💅", FUN),
    CategoryKind.fashion: KindInfo("Fashion", "👗", FUN),
    CategoryKind.gym: KindInfo("Gym", "🏋️", FUN),
    CategoryKind.betting: KindInfo("Betting", "🎲", FUN),
}

# Where a Merchant goes when the Plan has no Category of its own kind but has
# one that plainly covers it. Nothing looser: a wrong home is worse than an
# offer to add the right one.
_COVERED_BY: dict[CategoryKind, tuple[CategoryKind, ...]] = {
    CategoryKind.ride_hailing: (CategoryKind.transport,),
    CategoryKind.transport: (CategoryKind.ride_hailing,),
    CategoryKind.fuel: (CategoryKind.transport,),
}


def home_for(kind: CategoryKind, by_kind: Mapping[str, C]) -> C | None:
    """The Category that holds ``kind`` in a Plan, given the ones it has."""
    for option in (kind, *_COVERED_BY.get(kind, ())):
        if option in by_kind:
            return by_kind[option]
    return None


def kind_named(name: str) -> CategoryKind | None:
    """The kind a new Category's name says it is, so one the user makes called
    "Eating out" is found for KFC like the template's."""
    wanted = name.strip().casefold()
    return next((kind for kind, info in KINDS.items() if info.name.casefold() == wanted), None)
