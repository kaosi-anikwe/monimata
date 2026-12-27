# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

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
    # What else people call it. Only names that can't mean another kind: "Food"
    # could be groceries or eating out, and "Gas" for cooking or the car.
    also: tuple[str, ...] = ()


KINDS: dict[CategoryKind, KindInfo] = {
    CategoryKind.rent: KindInfo("Rent", "🏠", BILLS, ("House rent", "Housing", "Rent / Housing")),
    CategoryKind.electricity: KindInfo(
        "Electricity", "💡", BILLS, ("Light", "Light bill", "Power", "NEPA", "PHCN")
    ),
    CategoryKind.internet: KindInfo(
        "Internet & data",
        "📶",
        BILLS,
        ("Internet", "Data", "Airtime", "Airtime & data", "Data & airtime", "Wi-Fi", "Phone bill"),
    ),
    CategoryKind.bank_charges: KindInfo("Bank charges", "🏦", BILLS, ("Bank fees",)),
    CategoryKind.utilities: KindInfo("Water & waste", "🚰", BILLS, ("Water", "Waste", "Utilities")),
    CategoryKind.groceries: KindInfo(
        "Groceries",
        "🛒",
        EVERYDAY,
        ("Grocery", "Food & groceries", "Foodstuff", "Foodstuffs", "Supermarket"),
    ),
    CategoryKind.fuel: KindInfo("Fuel", "⛽", EVERYDAY, ("Petrol", "Diesel")),
    CategoryKind.car_maintenance: KindInfo(
        "Car maintenance", "🔧", EVERYDAY, ("Car repairs", "Mechanic")
    ),
    CategoryKind.ride_hailing: KindInfo(
        "Bolt or Uber",
        "🚕",
        EVERYDAY,
        ("Bolt", "Uber", "Bolt & Uber", "Uber & Bolt", "Taxi", "Cabs", "Ride hailing"),
    ),
    CategoryKind.transport: KindInfo(
        "Transport", "🚌", EVERYDAY, ("Transportation", "Transport fare", "Commute")
    ),
    CategoryKind.health: KindInfo(
        "Health",
        "🩺",
        EVERYDAY,
        ("Healthcare", "Medical", "Medicine", "Pharmacy", "Hospital", "Health & pharmacy"),
    ),
    CategoryKind.shopping: KindInfo("Shopping", "📦", EVERYDAY, ("Online shopping",)),
    CategoryKind.date_night: KindInfo("Date night", "💞", FAMILY),
    CategoryKind.school_fees: KindInfo("School fees", "🎒", FAMILY, ("Tuition",)),
    CategoryKind.kids: KindInfo("Kids", "🧸", FAMILY, ("Children",)),
    CategoryKind.family_support: KindInfo("Family support", "👪", FAMILY, ("Black tax",)),
    CategoryKind.pet_care: KindInfo("Pet care", "🐾", FAMILY, ("Pets",)),
    CategoryKind.car_loan: KindInfo("Car loan", "🚗", DEBT),
    CategoryKind.student_loan: KindInfo("Student loan", "🎓", DEBT),
    CategoryKind.credit_card: KindInfo("Credit card", "💳", DEBT),
    CategoryKind.personal_loan: KindInfo("Personal loan", "📱", DEBT, ("Loan repayment",)),
    CategoryKind.owed_to_family: KindInfo("Money owed to family", "🤝", DEBT),
    CategoryKind.emergency_fund: KindInfo(
        "Emergency fund", "🛟", SAVINGS, ("Emergency", "Emergencies")
    ),
    CategoryKind.something_big: KindInfo("Something big", "🎯", SAVINGS),
    CategoryKind.investments: KindInfo(
        "Savings & investments", "🌱", SAVINGS, ("Investments", "Investing")
    ),
    CategoryKind.guilt_free: KindInfo("Guilt-free spending", "🛍️", FUN),
    CategoryKind.eating_out: KindInfo(
        "Eating out",
        "🍲",
        FUN,
        ("Restaurants", "Restaurant", "Dining out", "Takeaway", "Fast food"),
    ),
    CategoryKind.events: KindInfo("Owambe & events", "🎊", FUN, ("Owambe", "Events", "Parties")),
    CategoryKind.travel: KindInfo("Travel", "✈️", FUN, ("Travels", "Vacation")),
    CategoryKind.gifts: KindInfo("Gifts", "🎁", FUN, ("Gift", "Presents")),
    CategoryKind.streaming: KindInfo("Streaming", "📺", FUN, ("Subscriptions",)),
    CategoryKind.gaming: KindInfo("Gaming", "🎮", FUN, ("Games",)),
    CategoryKind.hobbies: KindInfo("Hobbies", "🎨", FUN, ("Hobby",)),
    CategoryKind.beauty: KindInfo(
        "Hair & beauty", "💅", FUN, ("Hair", "Beauty", "Salon", "Barber")
    ),
    CategoryKind.fashion: KindInfo("Fashion", "👗", FUN, ("Clothing", "Clothes")),
    CategoryKind.gym: KindInfo("Gym", "🏋️", FUN, ("Fitness",)),
    CategoryKind.betting: KindInfo("Betting", "🎲", FUN, ("Bets", "Sports betting")),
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


def _plain(name: str) -> str:
    """Letters and digits only, so "Wi-Fi" is "wifi" and "&" is "and"."""
    return "".join(c for c in name.casefold().replace("&", "and") if c.isalnum())


_NAMED = {_plain(name): kind for kind, info in KINDS.items() for name in (info.name, *info.also)}


def kind_named(name: str) -> CategoryKind | None:
    """The kind a new Category's name says it is, so one the user makes called
    "Eating out" or "Restaurants" is found for KFC like the template's."""
    return _NAMED.get(_plain(name))
