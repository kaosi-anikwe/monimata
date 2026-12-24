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

"""Transaction categorisation pipeline.

The tiers, surest first. Each gives a Category; the first that does wins:
  1. The user's own rule for the Merchant        -> exact_match (settled), last_choice
  2. A bank's charge, by its Description         -> bank_charge (settled)
  3. The merchant list, by Category Kind         -> global_merchant
  4. Keywords, by Category Kind                  -> keyword
  5. Vector similarity (all-MiniLM-L6-v2)        -> vector
  6. Heuristic scoring (rapidfuzz + rules)       -> heuristic
  7. The user's own AI key, in a later task      -> llm

What isn't settled is a Prediction: it counts at once and waits in Review
(ADR 0007). Money in is Income unless it looks like a Refund.
"""

from app.services.categorization.merchants import (
    clean_narration,
    merchant_key,
    merchant_name,
    merchants_in,
)
from app.services.categorization.pipeline import Categoriser, Filed, file_transactions
from app.services.categorization.rules import refresh_rules

__all__ = [
    "Categoriser",
    "Filed",
    "clean_narration",
    "file_transactions",
    "merchant_key",
    "merchant_name",
    "merchants_in",
    "refresh_rules",
]
