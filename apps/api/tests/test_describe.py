# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""How each bank's Descriptions are shown. Real formats, made-up names and numbers."""

from __future__ import annotations

import pytest

import app.services.ingestion.banks  # noqa: F401 — registers the cleaners
from app.services.ingestion.describe import display_description, name_case

OPAY = [
    ("POS Transfer-SEGUN OLADIPO COLE", "Segun Oladipo Cole"),
    ("POS Transfer - SADE OKOYE", "Sade Okoye"),
    ("KILIMANJARO POLOPARK", "Kilimanjaro Polopark"),
    ("Transfer to DANIEL ABUBAKAR MUSA | OPay | 8100001234", "Daniel Abubakar Musa"),
    (
        "Transfer to POS Transfer- AINA OLUWASEMILORE CHRISTINE | MONIE POINT | 1234",
        "Aina Oluwasemilore Christine",
    ),
    ("Transfer from CHUKWUEMEKA GABRIEL OKORO OPay | 813****234", "Chukwuemeka Gabriel Okoro"),
    (
        "Transfer to POS Transfer-BISOLA DEBORAH ADAMU MONIE POINT | 5040001234",
        "Bisola Deborah Adamu",
    ),
    ("Transfer to Grace Bassey | PalmPay | 8110001234", "Grace Bassey"),
    ("Airtime | 8060001234 | AIR", "Airtime · 8060001234"),
    ("Mobile Data | 9010001234 | DataMtn", "Mobile data · 9010001234"),
    ("Electricity | 45000001234 | buypower_enugu_prepaid 48.9 kWh", "Electricity · 45000001234"),
    ("OWealth Interest Earned", "OWealth Interest Earned"),
    ("8030001234 | Personal Transfer", "8030001234 · Personal Transfer"),
    (
        "accessBank | 123****234 | TRFPay backFRM Transfer from OLUWADAMILOLA DAVID ADEOYE "
        "OLUWADAMILOLA DAVID ADEOYE TO OLUWADAMILOLA DAVID ADEOYE",
        "Oluwadamilola David Adeoye · Pay back",
    ),
    (
        "Access Bank | 123****234 | TRFFRM OLUWADAMILOLA DAVID ADEOYE "
        "TO OLUWADAMILOLA DAVID ADEOYE",
        "Oluwadamilola David Adeoye",
    ),
]

FIRSTBANK = [
    ("PA:UP044011261019150530000062/JOSEPH OLUWATOYIN AD", "Joseph Oluwatoyin Ad"),
    ("CPWInward:100004261022161610175064589855/OLUWADAMI", "Oluwadami"),
    ("ISW:MMB/Kora Payments N/Transfer Payment/AT104MFDS", "Kora Payments N"),
    ("3010001234:Int.Pd:28-06-2026 to 27-07-2026", "Interest"),
    ("23-Jul-2026 to 22-AUG-2026 SMS Alert Charge", "SMS alert charge"),
    ("23-Sep-2026 to 22-OCT-2026 SMS Alert Charge VAT", "SMS alert charge VAT"),
    ("VAT On Mntce Fee: NMC :Q4-2026", "Card maintenance VAT"),
    ("NMC Card Mntce: Q4-2026", "Card maintenance"),
    ("FIP CHARGES", "Transfer charge"),
    ("ATM WITHDRAWAL-UBA FACTORY ROAD ATM 10/ABA/539923", "ATM withdrawal · UBA Factory Road"),
    ("T COLE OJO COLE     001421 2MP1B560 LANG", "Cole Ojo Cole"),
    ("S83526658 FIP CHARGES Ref000750516862", "Transfer charge"),
    (
        "S13267862 Stamp Duty Charge on 1 TXNS FRM 04-06-2026 to 04-0 TRANSACTION(S)",
        "Stamp duty",
    ),
    (
        "S89464418 POS TRAN-EMART INTERNATIONAL LIM//NG/27102025 Ref000000171040/424501",
        "Emart International Lim",
    ),
    (
        "S69227497 POS TRAN-T DELUX CONCEPTS NI 003/LA/NG/09102025 Ref000000003469",
        "Delux Concepts Ni",
    ),
    (
        "S10006365 FIP:GTB/OKAFOR AMAKA PEACE/As discussed to ADEOYE Ref011066123088",
        "Okafor Amaka Peace · As discussed to ADEOYE",
    ),
    (
        "S92225356 FIP:MB:ACC/OJO SAMUEL/FBNMOBILE:OJO SAMUEL/NONE Ref000359336896",
        "Ojo Samuel",
    ),
    (
        "S23659829 FIP:MB:ACC/OLUWADAMILOLA DAVI/OLUWADAMILOLA DAVID Ref000968863181",
        "Oluwadamilola David",
    ),
    (
        "S60129504 FIP:PCM/OLUWADAMILOLA DAVI/Transfer from OLUWADAMI Ref001985634579",
        "Oluwadamilola Davi",
    ),
    (
        "S14393721 FBNMOBILE:ADEOYE FOLASHADE ELIZA/Pocket money Ref001750057149",
        "Adeoye Folashade Eliza · Pocket money",
    ),
    ("S14619143 FBNMOBILE:ETIM MERCY O/None Ref001757838669", "Etim Mercy O"),
]

ACCESS = [
    ("MOBILE TRF FROM ACCESS//OJO SAMUEL", "Ojo Samuel"),
    ("MOBILE TRF TO STL/  /Kora Payments", "Kora Payments"),
    ("MOBILE TRF TO GTB/for rent/OKAFOR AMAKA PEACE", "Okafor Amaka Peace · for rent"),
    ("Transfer from OLUWADAMILOLA DAVID adeoye", "Oluwadamilola David Adeoye"),
    ("OLUWADAMILOLA DAVID ADEOYE/NONE|OJO SAMUEL COLE", "Ojo Samuel Cole"),
    ("OLUWADAMILOLA DAVID ADEOYE/rent|OJO SAMUEL COLE", "Ojo Samuel Cole · rent"),
    ("WEB PYMT EMART INTERNATIONAL VICTORIA ISLA NG", "Emart International"),
    ("WEB PYMT EMART INTERNATIONAL ENUGU NG", "Emart International Enugu"),
    ("FGN Stamp Duty for 2 txns 01/05--07/05/26", "Stamp duty"),
    ("SMS Alert Fee-01/05-31/05/2026 + VAT", "SMS alert fee"),
]


@pytest.mark.parametrize(("narration", "shown"), ACCESS)
def test_access(narration: str, shown: str) -> None:
    assert display_description("access", narration) == shown


@pytest.mark.parametrize(("narration", "shown"), OPAY)
def test_opay(narration: str, shown: str) -> None:
    assert display_description("opay", narration) == shown


@pytest.mark.parametrize(("narration", "shown"), FIRSTBANK)
def test_firstbank(narration: str, shown: str) -> None:
    assert display_description("firstbank", narration) == shown


@pytest.mark.parametrize(
    ("narration", "shown"),
    [
        ("TRF FROM CHIOMA EZE", "Chioma Eze"),
        ("NIP TRANSFER TO ADA OBI", "Ada Obi"),
        ("NIP/ACME LTD/SALARY DEC", "Acme LTD Salary Dec"),
        ("TRANSFER/000012345678/ADA OBI", "Ada Obi"),
        ("POS SHOPRITE ALAUSA", "Shoprite Alausa"),
        ("POS/ATM WITHDRAWAL", "ATM Withdrawal"),
        # What it was for, not how it moved.
        ("NIP CHARGE", "NIP Charge"),
        ("TRANSFER LEVY", "Transfer Levy"),
        ("POS CHARGE", "POS Charge"),
        ("TRANSFER TO", "TRANSFER TO"),
        ("Lunch with Ada", "Lunch with Ada"),
    ],
)
def test_a_bank_without_a_cleaner_loses_only_the_channel(narration: str, shown: str) -> None:
    assert display_description("gtbank", narration) == shown
    assert display_description(None, narration) == shown


def test_name_case_leaves_mixed_case_and_acronyms() -> None:
    assert name_case("Remita Checkout") == "Remita Checkout"
    assert name_case("UBA FACTORY ROAD") == "UBA Factory Road"
    assert name_case("BLESSING'S KITCHEN") == "Blessing's Kitchen"
