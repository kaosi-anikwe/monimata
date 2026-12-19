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
Days and months on the calendar in Lagos.

MoniMata's users are in Nigeria, so "today", "this month" and the month a
transaction belongs to follow the clock in Lagos (WAT: UTC+1, no daylight
saving), not UTC. A card payment at 00:30 on 1 June in Lagos is a June
transaction, though it is still 31 May in UTC.

Timestamps are stored as ``timestamptz``. These helpers turn a calendar day or
month into the moments that bound it, and a moment into its day or month.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

from dateutil.relativedelta import relativedelta
from sqlalchemy import ColumnElement, ColumnExpressionArgument, Date, cast, func

LAGOS_TZ = "Africa/Lagos"
LAGOS = ZoneInfo(LAGOS_TZ)


def now() -> datetime:
    return datetime.now(LAGOS)


def today() -> date:
    return now().date()


def current_month() -> date:
    """The first day of the current month."""
    return today().replace(day=1)


def local_date(moment: datetime) -> date:
    """The Lagos calendar day a moment falls on. A naive moment is taken as UTC."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(LAGOS).date()


def month_of(moment: datetime) -> date:
    """The month (first day) a moment falls in."""
    return local_date(moment).replace(day=1)


def day_start(day: date) -> datetime:
    """Midnight at the start of ``day``, as an aware datetime."""
    return datetime.combine(day, time(), tzinfo=LAGOS)


def day_bounds(day: date) -> tuple[datetime, datetime]:
    """(start, end) of a day: start inclusive, end exclusive."""
    return day_start(day), day_start(day + relativedelta(days=1))


def month_bounds(month: date) -> tuple[datetime, datetime]:
    """(start, end) of the month ``month`` falls in: start inclusive, end exclusive."""
    first = month.replace(day=1)
    return day_start(first), day_start(first + relativedelta(months=1))


def local(column: ColumnExpressionArgument[datetime]) -> ColumnElement[datetime]:
    """SQL: a ``timestamptz`` column as the wall-clock time in Lagos."""
    return func.timezone(LAGOS_TZ, column)


def sql_month(column: ColumnExpressionArgument[datetime]) -> ColumnElement[date]:
    """SQL: the month (first day, as a date) a ``timestamptz`` column falls in."""
    return cast(func.date_trunc("month", local(column)), Date)
