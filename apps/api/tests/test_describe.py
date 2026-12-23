"""How each bank's Descriptions are shown, from real narrations."""

from __future__ import annotations

import pytest

import app.services.ingestion.banks  # noqa: F401 — registers the cleaners
from app.services.ingestion.describe import display_description, name_case

OPAY = [
    ("POS Transfer-VITUS CHIJIOKE UGWU", "Vitus Chijioke Ugwu"),
    ("POS Transfer - RITA AYOGU", "Rita Ayogu"),
    ("KILIMANJARO POLOPARK", "Kilimanjaro Polopark"),
    ("Transfer to SAMSON AMAECHI OMEJE | OPay | 8106234590", "Samson Amaechi Omeje"),
    (
        "Transfer to POS Transfer- ONAH NMESOMACHUKWU HEPHZIBAH | MONIE POINT | 5685",
        "Onah Nmesomachukwu Hephzibah",
    ),
    ("Transfer from SOMTOCHUKWU GODFREY OFODU OPay | 813****877", "Somtochukwu Godfrey Ofodu"),
    (
        "Transfer to POS Transfer-IFEOMA LOVELYN MBONU MONIE POINT | 5824521682",
        "Ifeoma Lovelyn Mbonu",
    ),
    ("Transfer to Lucky Ajukwu | PalmPay | 8111318268", "Lucky Ajukwu"),
    ("Airtime | 8068981240 | AIR", "Airtime · 8068981240"),
    ("Mobile Data | 9016456964 | DataMtn", "Mobile data · 9016456964"),
    ("Electricity | 45112236869 | buypower_enugu_prepaid 48.9 kWh", "Electricity · 45112236869"),
    ("OWealth Interest Earned", "OWealth Interest Earned"),
    ("8037272698 | Personal Transfer", "8037272698 · Personal Transfer"),
    (
        "accessBank | 147****532 | TRFPay backFRM Transfer from KAOSISOCHUKWU HENRY ANIKWE "
        "KAOSISOCHUKWU HENRY ANIKWE TO KAOSISOCHUKWU HENRY ANIKWE",
        "Kaosisochukwu Henry Anikwe · Pay back",
    ),
    (
        "Access Bank | 147****532 | TRFFRM KAOSISOCHUKWU HENRY ANIKWE "
        "TO KAOSISOCHUKWU HENRY ANIKWE",
        "Kaosisochukwu Henry Anikwe",
    ),
]

FIRSTBANK = [
    ("PA:UP044011261019150530000062/GODWIN ONYEMAECHI AN", "Godwin Onyemaechi An"),
    ("CPWInward:100004261022161610175064589855/KAOSISOCH", "Kaosisoch"),
    ("ISW:MMB/Kora Payments N/Transfer Payment/AT104MFDS", "Kora Payments N"),
    ("3167435395:Int.Pd:28-06-2026 to 27-07-2026", "Interest"),
    ("23-Jul-2026 to 22-AUG-2026 SMS Alert Charge", "SMS alert charge"),
    ("23-Sep-2026 to 22-OCT-2026 SMS Alert Charge VAT", "SMS alert charge VAT"),
    ("VAT On Mntce Fee: NMC :Q4-2026", "Card maintenance VAT"),
    ("NMC Card Mntce: Q4-2026", "Card maintenance"),
    ("FIP CHARGES", "Transfer charge"),
    ("ATM WITHDRAWAL-UBA FACTORY ROAD ATM 10/ABA/539923", "ATM withdrawal · UBA Factory Road"),
    ("T IGWE EZE IGWE     001421 2MP1B560 LANG", "Igwe Eze Igwe"),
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
        "S69227497 POS TRAN-T JOVIT CONCEPTS NI 003/LA/NG/09102025 Ref000000003469",
        "Jovit Concepts Ni",
    ),
    (
        "S10006365 FIP:GTB/OBIOHA NNEKA GLORY/As discussed to ANIKWE Ref011066123088",
        "Obioha Nneka Glory · As discussed to ANIKWE",
    ),
    (
        "S92225356 FIP:MB:ACC/EZE SAMSON/FBNMOBILE:EZE SAMSON/NONE Ref000359336896",
        "Eze Samson",
    ),
    (
        "S23659829 FIP:MB:ACC/KAOSISOCHUKWU HENR/KAOSISOCHUKWU HENRY Ref000968863181",
        "Kaosisochukwu Henry",
    ),
    (
        "S60129504 FIP:PCM/KAOSISOCHUKWU HENR/Transfer from KAOSISOCH Ref001985634579",
        "Kaosisochukwu Henr",
    ),
    (
        "S14393721 FBNMOBILE:ANIKWE OGOCHUKWU BERNA/Pocket money Ref001750057149",
        "Anikwe Ogochukwu Berna · Pocket money",
    ),
    ("S14619143 FBNMOBILE:DUKE GRACE E/None Ref001757838669", "Duke Grace E"),
]


@pytest.mark.parametrize(("narration", "shown"), OPAY)
def test_opay(narration: str, shown: str) -> None:
    assert display_description("opay", narration) == shown


@pytest.mark.parametrize(("narration", "shown"), FIRSTBANK)
def test_firstbank(narration: str, shown: str) -> None:
    assert display_description("firstbank", narration) == shown


def test_a_bank_without_a_cleaner_shows_its_text() -> None:
    assert display_description("gtbank", "POS/ATM WITHDRAWAL") == "POS/ATM WITHDRAWAL"
    assert display_description(None, "Lunch with Ada") == "Lunch with Ada"


def test_name_case_leaves_mixed_case_and_acronyms() -> None:
    assert name_case("Remita Checkout") == "Remita Checkout"
    assert name_case("UBA FACTORY ROAD") == "UBA Factory Road"
    assert name_case("BLESSING'S KITCHEN") == "Blessing's Kitchen"
