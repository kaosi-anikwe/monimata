# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
The currencies a plan can use: every ISO 4217 currency in use,
whatever its decimals. Funds, precious metals and test codes are left out.

Amounts are stored in milliunits (thousandths of the currency, as YNAB does),
so every currency fits one scale and changing a plan's currency relabels its
amounts without rescaling them. A currency's decimals only decide how
amounts are shown, typed and rounded (app/core/money.py).

The app keeps its own list with names and flags (src/lib/money/currencies.ts);
both must offer the same codes.
"""

from __future__ import annotations

DEFAULT_CURRENCY = "NGN"

_NO_DECIMALS = "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF"
_THREE_DECIMALS = "BHD IQD JOD KWD LYD OMR TND"
_TWO_DECIMALS = """
    AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN
    BWP BYN BZD CAD CDF CHF CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB
    EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR
    JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT
    MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP
    PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN
    SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD UYU UZS VES XCD XCG
    YER ZAR ZMW ZWG
"""

# Code → decimal places (ISO 4217 minor unit).
DECIMALS: dict[str, int] = {
    **{code: 2 for code in _TWO_DECIMALS.split()},
    **{code: 0 for code in _NO_DECIMALS.split()},
    **{code: 3 for code in _THREE_DECIMALS.split()},
}

# Symbols for the API's own text (notifications). Others show their code.
SYMBOLS: dict[str, str] = {
    "NGN": "₦",
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
    "GHS": "GH₵",
    "KES": "KSh",
    "ZAR": "R",
    "JPY": "¥",
    "CNY": "CN¥",
    "INR": "₹",
    "CAD": "CA$",
    "AUD": "A$",
    "XOF": "CFA",
    "XAF": "FCFA",
}


def is_supported(code: str) -> bool:
    return code in DECIMALS
