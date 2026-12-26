# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Import every bank package to trigger self-registration.

To add a new bank:
  1. Create ``banks/<slug>/`` with an ``__init__.py`` and an ``email.py``
     (or other channel modules as needed).
  2. Add an import for that package below — that's it.
     The bank's parser module calls ``register_email_parser()`` at import
     time, which adds it to the central registry automatically.
"""

from . import access, firstbank, gtbank, opay, uba, zenith  # noqa: F401
