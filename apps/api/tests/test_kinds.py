# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The names that say what a Category is for."""

from __future__ import annotations

import pytest

from app.services.categorization.kinds import KINDS, CategoryKind, _plain, kind_named


def test_no_name_stands_for_two_kinds():
    names = [_plain(name) for info in KINDS.values() for name in (info.name, *info.also)]
    assert len(names) == len(set(names))


@pytest.mark.parametrize(
    ("name", "kind"),
    [
        ("Eating out", CategoryKind.eating_out),
        ("  internet AND data ", CategoryKind.internet),
        ("Data", CategoryKind.internet),
        ("wifi", CategoryKind.internet),
        ("Black Tax", CategoryKind.family_support),
        # Could be more than one kind, or none.
        ("Food", None),
        ("Gas", None),
        ("Chop money", None),
        ("Data science course", None),
        ("🍲", None),
    ],
)
def test_the_kind_a_name_says(name: str, kind: CategoryKind | None):
    assert kind_named(name) == kind
