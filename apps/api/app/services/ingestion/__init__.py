# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Bank data ingestion subsystem.

Importing this package populates the registry with all supported banks and
their channel parsers.  Simply doing::

    from app.services.ingestion import parse_email_alert, list_supported_banks

is sufficient — the import chain triggers registration automatically.

Public API
----------
``list_supported_banks()``
    Returns every registered bank sorted by display name.  Drive the
    "add account" bank picker on the frontend from this list.

``is_bank_supported(slug)``
    Fast membership check used by account-creation validation.

``parse_email_alert(body, sender)``
    Parse a bank alert email.  Raises ``UnsupportedBankError`` if the
    sender domain is not registered; raises ``ValueError`` if the parser
    cannot extract data from a recognised format.

``UnsupportedBankError``
    Exception raised when no parser is registered for an email sender.
"""

# Import the banks package — this single import triggers all bank modules,
# which call register_email_parser() as a module-level side-effect.
from app.services.ingestion import banks as _banks  # noqa: F401
from app.services.ingestion.base import (
    EmailBankParser,
    ParsedReceipt,
    ParsedStatement,
    ParsedTransaction,
    Party,
    ReceiptBankParser,
    StatementBankParser,
)
from app.services.ingestion.channels.email import (
    UnsupportedBankError,
    parse_email_alert,
    probe_email_content,
)
from app.services.ingestion.channels.receipt import (
    ReceiptFile,
    read_receipt,
)
from app.services.ingestion.channels.statement import (
    UnsupportedChannelError,
    derive_statement_password,
    identify_statement,
    parse_statement,
    register_statement_password_fn,
)
from app.services.ingestion.describe import display_description
from app.services.ingestion.registry import (
    BankInfo,
    get_bank,
    is_bank_supported,
    list_supported_banks,
)

__all__ = [
    "display_description",
    # Base types
    "ParsedReceipt",
    "ParsedStatement",
    "Party",
    "ParsedTransaction",
    "EmailBankParser",
    "StatementBankParser",
    "ReceiptBankParser",
    # Registry
    "BankInfo",
    "get_bank",
    "is_bank_supported",
    "list_supported_banks",
    # Exceptions
    "UnsupportedBankError",
    "UnsupportedChannelError",
    # Email channel
    "parse_email_alert",
    "probe_email_content",
    # Statement channel
    "parse_statement",
    "identify_statement",
    "derive_statement_password",
    "register_statement_password_fn",
    # Receipt channel
    "ReceiptFile",
    "read_receipt",
]
