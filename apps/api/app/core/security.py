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
Security utilities for the public calculation engine.

This module contains ONLY:
  - JWT verification using the PUBLIC KEY
  - AES-256-GCM encryption for PII columns (account numbers), and for the pass
    a push's Confirm button sends back
  - Fernet BYOK key encryption
"""

from __future__ import annotations

import base64
import os
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from jose import JWTError, jwt

from app.core.config import settings

# ── JWT (decode only — no private key) ────────────────────────────────────────


def _decode_pem(b64_value: str) -> str:
    """Decode a base64-encoded PEM string into the raw PEM text."""
    return base64.b64decode(b64_value).decode()


def _jwt_decode_key() -> str:
    if settings.JWT_PUBLIC_KEY:
        return _decode_pem(settings.JWT_PUBLIC_KEY)
    return settings.SECRET_KEY


def _jwt_algorithm() -> str:
    return "RS256" if settings.JWT_PUBLIC_KEY else "HS256"


def decode_access_token(token: str) -> dict[str, Any]:
    """
    Decode and verify an access token using the PUBLIC key.

    The public engine cannot mint tokens — it can only verify them.
    Raises jose.JWTError on any failure (expired, invalid signature, blocklisted).
    """
    payload = jwt.decode(
        token,
        _jwt_decode_key(),
        algorithms=[_jwt_algorithm()],
        options={"require": ["sub", "exp", "type"]},
    )
    if payload.get("type") != "access":
        raise JWTError("Not an access token")

    # Check if the token has been explicitly revoked via logout.
    jti = payload.get("jti")
    if jti:
        from app.core.redis_client import is_token_blocklisted

        if is_token_blocklisted(jti):
            raise JWTError("Token has been revoked")

    return payload


# ── AES-256-GCM PII encryption ────────────────────────────────────────────────


def _aes_key() -> bytes:
    """Return the 32-byte AES key from config (stored as 64-char hex string)."""
    key_hex = settings.AES_ENCRYPTION_KEY
    if not key_hex or len(key_hex) < 64:
        raise RuntimeError("AES_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)")
    return bytes.fromhex(key_hex[:64])


def encrypt_pii(plaintext: str) -> str:
    """
    Encrypt a PII string with AES-256-GCM.
    Output: base64-encoded  nonce(12) + ciphertext + tag(16)
    """
    key = _aes_key()
    nonce = os.urandom(12)
    aesgcm = AESGCM(key)
    ct = aesgcm.encrypt(nonce, plaintext.encode(), None)  # ct includes 16-byte tag
    return base64.b64encode(nonce + ct).decode()


def decrypt_pii(blob: str) -> str:
    """Decrypt a value produced by encrypt_pii."""
    key = _aes_key()
    raw = base64.b64decode(blob)
    nonce, ct = raw[:12], raw[12:]
    aesgcm = AESGCM(key)
    return aesgcm.decrypt(nonce, ct, None).decode()


# ── The Confirm button's pass ─────────────────────────────────────────────────

# Sealed in with each pass, so nothing else encrypted with the key opens as one.
_CONFIRM_PASS = b"push-confirm"


def seal_confirm_pass(content: str) -> str:
    """Encrypt what a push's Confirm may do, for the phone to send back."""
    nonce = os.urandom(12)
    sealed = AESGCM(_aes_key()).encrypt(nonce, content.encode(), _CONFIRM_PASS)
    return base64.urlsafe_b64encode(nonce + sealed).decode()


def open_confirm_pass(sealed: str) -> str | None:
    """What ``seal_confirm_pass`` was given, or None if this isn't from it."""
    try:
        raw = base64.urlsafe_b64decode(sealed)
        return AESGCM(_aes_key()).decrypt(raw[:12], raw[12:], _CONFIRM_PASS).decode()
    except (InvalidTag, ValueError):
        return None


# ── Fernet BYOK key encryption ────────────────────────────────────────────────


def _fernet():
    from cryptography.fernet import Fernet

    key = settings.FERNET_KEY
    if not key:
        raise RuntimeError(
            "FERNET_KEY is not set. "
            'Generate one with: python -c "from cryptography.fernet import Fernet;'
            'print(Fernet.generate_key().decode())"'
        )
    return Fernet(key.encode())


def encrypt_api_key(plaintext: str) -> str:
    """Encrypt a BYOK API key for storage in UserAiCredential.encrypted_api_key."""
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_api_key(ciphertext: str) -> str:
    """Decrypt a stored BYOK API key. Use in Celery workers only; never log the result."""
    return _fernet().decrypt(ciphertext.encode()).decode()
