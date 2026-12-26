# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Who really sent an email.

Anyone can write any sender on an email, and the text of a real alert is easy to
copy. What can't be made up is a signature: a mail service signs what it sends
with a key only it holds, and a changed copy no longer fits the signature.
Cloudflare checks this as an email arrives and writes the result on top of it,
in ``Authentication-Results`` (RFC 8601), which the email worker passes on.
"""

from __future__ import annotations

import re

# Who writes the result. The worker sends only the topmost one: an email can
# come with others of its own making.
_CHECKED_BY = "mx.cloudflare.net"

_QUOTED = re.compile(r'"(?:\\.|[^"\\])*"')
_COMMENT = re.compile(r"\([^()]*\)")

_GMAIL = {"gmail.com", "googlemail.com"}


def _split(address: str) -> tuple[str, str]:
    name, _, domain = address.strip().lower().rpartition("@")
    return name, domain


def proven_domains(results: str | None) -> frozenset[str]:
    """The domains Cloudflare confirmed an email came from: those that signed
    it, and the sender's when its own rules (DMARC) say it's genuine.

    The result also quotes what the sender chose, such as the address it gave,
    so anything that could pass for a result without being one counts for
    nothing.
    """
    text = _QUOTED.sub(" ", results or "")
    while (without := _COMMENT.sub(" ", text)) != text:
        text = without
    checked_by, _, checks = text.partition(";")
    if checked_by.split()[:1] != [_CHECKED_BY] or re.search(r'["()\\]', text):
        return frozenset()

    proven = set()
    for check in checks.split(";"):
        result, *properties = check.split() or [""]
        named = {"dkim=pass": "header.d=", "dmarc=pass": "header.from="}.get(result.lower())
        if named is None:
            continue
        domains = [p[len(named) :] for p in properties if p.lower().startswith(named)]
        if len(domains) == 1 and domains[0]:
            proven.add(domains[0].lower().rstrip("."))
    return frozenset(proven)


def is_from(address: str, sender: str, proven: frozenset[str]) -> bool:
    """Whether *sender*, the address on an email, is *address* and is proven.

    Gmail ignores dots and what follows a +, so ``ada.obi@gmail.com`` and
    ``adaobi+bank@gmail.com`` are one mailbox.
    """
    (name, domain), (sent_name, sent_domain) = _split(address), _split(sender)
    if not name or sent_domain not in proven:
        return False
    if domain in _GMAIL and sent_domain in _GMAIL:
        return _gmail_name(name) == _gmail_name(sent_name)
    return (name, domain) == (sent_name, sent_domain)


def _gmail_name(name: str) -> str:
    return name.partition("+")[0].replace(".", "")
