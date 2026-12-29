# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The Streak: the days in a row the user kept up with their Transactions.

A day counts once the user reviews, adds or edits one, however much still
waits, so the first of those starts a Streak. Two kinds of day keep one going
without adding to it: a quiet one, when nothing waited for them, and each week's
(Monday to Sunday) free day, the first they miss. Any other missed day ends it.

Only someone whose Bank Alerts are working has quiet days. For anyone else
nothing might ever wait, and their Streak would never end.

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
from app.services.held_alerts import alerts_work
from app.services.nudge_engine import user_zone
from app.services.plans import running_plan_ids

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


def _add_up(days: Iterable[StreakDay]) -> tuple[int, int]:
    """What the days, in order, come to: the Streak running at the end (or 0)
    and the best one."""
    running = best = 0
    before: date | None = None
    for row in days:
        if row.kind == "missed" or (before is not None and row.day != before + ONE_DAY):
            running = 0
        if row.kind == "reviewed":
            running += 1
        best = max(best, running)
        before = row.day
    return running, best


def _asked_nothing(db: Session, user: User, day: date) -> bool:
    """Whether the day had nothing for the user to do: their Bank Alerts were
    working, and left nothing in Review. So does every day while all of their
    Plans are locked, as they can't do anything there."""
    if not db.query(running_plan_ids(str(user.id)).exists()).scalar():
        return True
    evening = datetime.combine(day, time(EVENING), user_zone(user))
    return not _waited(db, user, evening) and alerts_work(db, str(user.id), evening)


def _waited(db: Session, user: User, evening: datetime) -> bool:
    """Whether something that came in before that evening still waits in Review,
    in any of the user's Plans that aren't locked."""
    waiting = (
        db.query(Transaction.id)
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(
            Transaction.plan_id.in_(running_plan_ids(str(user.id))),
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
    """Settle the days before ``today`` that ended without counting, while a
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
        if _asked_nothing(db, user, day):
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
    running, best = _add_up(rows)
    kinds = {row.day: row.kind for row in rows}
    week = [_monday(today) + timedelta(days=n) for n in range(7)]
    return Streak(
        today=today,
        days=running,
        best=best,
        week=[WeekDay(day, kinds.get(day)) for day in week],
    )


def read_streak(db: Session, user: User, now: datetime | None = None) -> Streak:
    today = _today(user, now)
    _close_days(db, user, today)
    return _read(db, user, today)


def count_today(db: Session, user_id: str, now: datetime | None = None) -> Streak | None:
    """The user reviewed, added or edited a Transaction. Returns the Streak when that made today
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
