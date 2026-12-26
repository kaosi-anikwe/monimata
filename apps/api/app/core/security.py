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
  - AES-256-GCM encryption for PII columns (account numbers), and for the passes
    that stand in for a sign-in (app.services.passes)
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


def decode_erase_token(token: str) -> str:
    """The id of the user the auth hub wants erased. An access token doesn't
    do: only the hub signs these, once the user has confirmed by email."""
    payload = jwt.decode(
        token,
        _jwt_decode_key(),
        algorithms=[_jwt_algorithm()],
        options={"require": ["sub", "exp", "type"]},
    )
    if payload.get("type") != "erase":
        raise JWTError("Not an erase token")
    return payload["sub"]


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


# ── Passes ────────────────────────────────────────────────────────────────────


def seal_pass(content: str, purpose: bytes) -> str:
    """Encrypt what the phone's own code may do, for it to send back.

    ``purpose`` is sealed in, so nothing else encrypted with the key, a pass
    for something else included, opens as one.
    """
    nonce = os.urandom(12)
    sealed = AESGCM(_aes_key()).encrypt(nonce, content.encode(), purpose)
    return base64.urlsafe_b64encode(nonce + sealed).decode()


def open_pass(sealed: str, purpose: bytes) -> str | None:
    """What ``seal_pass`` was given, or None if this isn't from it."""
    try:
        raw = base64.urlsafe_b64decode(sealed)
        return AESGCM(_aes_key()).decrypt(raw[:12], raw[12:], purpose).decode()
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
    """Encrypt a user's own AI key, for ``AiKey.encrypted_key``."""
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_api_key(ciphertext: str) -> str:
    """Decrypt a user's own AI key, to call its provider. Never log the result."""
    return _fernet().decrypt(ciphertext.encode()).decode()
