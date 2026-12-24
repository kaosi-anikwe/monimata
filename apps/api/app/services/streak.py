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

"""The Streak: the days in a row the user kept up with Review.

A day counts once the user reviews something, however much still waits, so the
first review starts a Streak. While one runs, a day also counts by itself when
nothing waited for them, and each week (Monday to Sunday) has one free day: a
missed one that keeps the Streak without adding to it. Any other missed day ends
it.

Only the days are stored (``StreakDay``); the numbers are worked out from them.
Days are on the user's own clock.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.streak_day import DayKind, StreakDay
from app.models.transaction import Transaction, in_review
from app.models.user import User
from app.services.nudge_engine import user_zone
from app.services.plans import member_plan_ids

# What comes in from this hour can wait until tomorrow. The evening nudge goes
# out at the same time, so what it counts is what the day still asks for.
EVENING = 19
ONE_DAY = timedelta(days=1)


@dataclass(frozen=True)
class WeekDay:
    day: date
    # None when it did nothing for a Streak: it's still to come, or none was
    # running.
    kind: DayKind | None


@dataclass(frozen=True)
class Streak:
    # On the user's clock.
    today: date
    # 0 when none is running.
    days: int
    best: int
    # This week, Monday first.
    week: list[WeekDay]

    @property
    def reviewed_today(self) -> bool:
        return WeekDay(self.today, "reviewed") in self.week


def _monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def _today(user: User, now: datetime | None) -> date:
    return (now or clock.now()).astimezone(user_zone(user)).date()


def _runs(days: Iterable[StreakDay]) -> list[int]:
    """How many days each Streak counted, oldest first, given the days in
    order. The last is the one running, or 0."""
    runs = [0]
    before: date | None = None
    for row in days:
        if before is not None and row.day != before + ONE_DAY and runs[-1]:
            runs.append(0)
        if row.kind == "missed":
            runs.append(0)
        elif row.kind != "free":
            runs[-1] += 1
        before = row.day
    return runs


def _waited(db: Session, user: User, day: date) -> bool:
    """Whether something that came in before that evening still waits in Review,
    in any of the user's Plans."""
    evening = datetime.combine(day, time(EVENING), user_zone(user))
    waiting = (
        db.query(Transaction.id)
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(
            Transaction.plan_id.in_(member_plan_ids(str(user.id))),
            Transaction.created_at < evening,
            in_review(),
        )
    )
    return bool(db.query(waiting.exists()).scalar())


def _free_day_used(db: Session, user: User, day: date) -> bool:
    monday = _monday(day)
    used = db.query(StreakDay).filter(
        StreakDay.user_id == user.id,
        StreakDay.kind == "free",
        StreakDay.day.between(monday, monday + timedelta(days=6)),
    )
    return bool(db.query(used.exists()).scalar())


def _close_days(db: Session, user: User, today: date) -> None:
    """Settle the days before ``today`` that ended without a review, while a
    Streak was running. Safe to run again."""
    last = (
        db.query(StreakDay)
        .filter(StreakDay.user_id == user.id, StreakDay.day < today)
        .order_by(StreakDay.day.desc())
        .first()
    )
    if last is None:
        return
    day, kind = last.day, last.kind
    while kind != "missed" and day + ONE_DAY < today:
        day += ONE_DAY
        if not _waited(db, user, day):
            kind = "quiet"
        elif not _free_day_used(db, user, day):
            kind = "free"
        else:
            kind = "missed"
        db.execute(
            insert(StreakDay).values(user_id=user.id, day=day, kind=kind).on_conflict_do_nothing()
        )


def _read(db: Session, user: User, today: date) -> Streak:
    rows = db.query(StreakDay).filter(StreakDay.user_id == user.id).order_by(StreakDay.day).all()
    runs = _runs(rows)
    kinds = {row.day: row.kind for row in rows}
    week = [_monday(today) + timedelta(days=n) for n in range(7)]
    return Streak(
        today=today,
        days=runs[-1],
        best=max(runs),
        week=[WeekDay(day, kinds.get(day)) for day in week],
    )


def read_streak(db: Session, user: User, now: datetime | None = None) -> Streak:
    today = _today(user, now)
    _close_days(db, user, today)
    return _read(db, user, today)


def count_today(db: Session, user_id: str, now: datetime | None = None) -> Streak | None:
    """The user reviewed something. Returns the Streak when that made today
    count, or None when it already did."""
    user = db.get(User, user_id)
    if user is None:
        return None
    today = _today(user, now)
    _close_days(db, user, today)
    counted = db.execute(
        insert(StreakDay)
        .values(user_id=user.id, day=today, kind="reviewed")
        .on_conflict_do_update(
            # A phone taken west can come back to a day that was settled.
            index_elements=["user_id", "day"],
            set_={"kind": "reviewed"},
            where=StreakDay.kind != "reviewed",
        )
        .returning(StreakDay.day)
    ).first()
    return _read(db, user, today) if counted else None


def close_all(db: Session, now: datetime | None = None) -> int:
    """Settle the days that have ended on each user's clock, for everyone whose
    Streak is running. Returns how many users had one to settle."""
    latest = (
        db.query(StreakDay.user_id, func.max(StreakDay.day).label("day"))
        .group_by(StreakDay.user_id)
        .subquery()
    )
    running = (
        db.query(User, StreakDay.day)
        .options(selectinload(User.push_devices))
        .join(latest, latest.c.user_id == User.id)
        .join(StreakDay, (StreakDay.user_id == User.id) & (StreakDay.day == latest.c.day))
        .filter(StreakDay.kind != "missed")
        .all()
    )
    settled = 0
    for user, day in running:
        today = _today(user, now)
        if day + ONE_DAY < today:
            _close_days(db, user, today)
            db.commit()
            settled += 1
    return settled
