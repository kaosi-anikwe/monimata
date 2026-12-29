# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # ── Core ──────────────────────────────────────────────────────────────────
    # Empty default allows construction without args; validator below enforces
    # that the value is set via the .env file or environment variable at runtime.
    DATABASE_URL: str = ""
    REDIS_URL: str = "redis://localhost:6379/0"
    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://localhost:8081"]

    # ── JWT ───────────────────────────────────────────────────────────────────
    # The public engine only needs the PUBLIC KEY to verify tokens.
    JWT_PUBLIC_KEY: str = ""  # base64-encoded public key
    JWT_ALGORITHM: str = "RS256"

    # HS256 fallback for development (used only when RS256 public key is absent)
    SECRET_KEY: str = "change-me-in-production"

    # ── Encryption ────────────────────────────────────────────────────────────
    # 32-byte (64-char hex) key for AES-256-GCM used on PII columns
    AES_ENCRYPTION_KEY: str = ""
    # Fernet key for the users' own AI keys (AiKey).
    # Generate:
    # python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    FERNET_KEY: str = ""

    # ── Sentry ────────────────────────────────────────────────────────────────
    SENTRY_DSN: str = ""  # Leave blank to disable Sentry
    SENTRY_TRACES_SAMPLE_RATE: float = 0.2  # Fraction of transactions to trace

    # ── Email-worker webhook ──────────────────────────────────────────────────
    # Shared secret that the Cloudflare email-worker sends in X-MoniMata-Secret.
    BANK_ALERT_WEBHOOK_SECRET: str = ""

    # Domain used for alert forwarding addresses (<username>@<domain>).
    DOMAIN: str = "monimata.ng"

    # ── Email ─────────────────────────────────────────────────────────────────
    # Resend's key. One that can only send is enough. Without it, nobody gets
    # Gmail's link to finish setting up forwarding.
    RESEND_API_KEY: str = ""

    # ── Environment ───────────────────────────────────────────────────────────
    ENV: str = "development"  # "development" | "production"

    # ── Client version enforcement ────────────────────────────────────────────
    # The oldest version of the mobile app this API still works with. Older ones
    # show a page asking for the update. Empty (or "0.0.0") lets every one in.
    MIN_APP_VERSION: str = ""  # e.g. "0.4.0"

    # ── Help ──────────────────────────────────────────────────────────────────
    # The website, which has the same articles as the app's Help.
    SITE_URL: str = "https://monimata.ng"

    # ── Sanity Content Lake ───────────────────────────────────────────────────
    SANITY_PROJECT_ID: str = ""
    SANITY_DATASET: str = "production"
    SANITY_API_VERSION: str = "2024-01-01"
    # Read token — only required if the dataset is private.
    SANITY_API_TOKEN: str = ""

    # ── Umami ─────────────────────────────────────────────────────────────────
    # Where anonymous counts from the app go. The app has a website of its own
    # there, apart from monimata.ng's. Without its id nothing is counted.
    UMAMI_URL: str = "https://a.monimata.ng"
    UMAMI_WEBSITE_ID: str = ""

    # ── Logging ───────────────────────────────────────────────────────────────
    LOG_LEVEL: str = "INFO"  # DEBUG | INFO | WARNING | ERROR
    LOG_DIR: str = "logs"  # relative to the working directory (apps/api)

    @model_validator(mode="after")
    def _require_database_url(self) -> Settings:
        if not self.DATABASE_URL:
            raise ValueError(
                "DATABASE_URL must be set via .env or the DATABASE_URL environment variable"
            )
        return self


settings = Settings()
