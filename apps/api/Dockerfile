# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

FROM python:3.11-slim

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/

# EMBEDDINGS=false builds a lighter image (about 2 GB smaller) without PyTorch,
# sentence-transformers and the embedding model. The web API and Celery beat
# never load the model, so docker-compose.yml uses it for local development.
# Only the Celery worker needs the full image, which stays the default.
ARG EMBEDDINGS=true

# Install only the OS packages required at runtime.
# libgomp1: OpenMP runtime required by PyTorch CPU kernels (sentence-transformers).
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        bash \
        tesseract-ocr \
        libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Store HuggingFace model cache inside the image so workers never download
# the model at runtime.  Build arg lets CI override the path if needed.
ENV HF_HOME=/app/.cache/huggingface

# Copy dependency files first so Docker can cache the install layer.
COPY pyproject.toml uv.lock ./

# Install dependencies into the system Python (no virtualenv inside Docker).
# --frozen ensures the lockfile is respected exactly. The light image skips
# PyTorch and sentence-transformers. pyproject.toml takes PyTorch's CPU build on
# Linux, so neither image carries GPU libraries.
RUN if [ "$EMBEDDINGS" = "true" ]; then \
        uv sync --frozen --no-dev --no-install-project; \
    else \
        uv sync --frozen --no-dev --no-install-project \
            --no-install-package torch \
            --no-install-package sentence-transformers; \
    fi

# Pre-download all-MiniLM-L6-v2 into the image.
# This runs after uv sync so the sentence-transformers package is available.
# The downloaded model is baked into this layer; workers start with a warm model.
#
# NOTE: the pgvector Postgres extension (CREATE EXTENSION vector) must be
# installed on the database server separately — e.g. on Ubuntu/Debian:
#   apt-get install postgresql-<version>-pgvector
# The first migration (60c5ef36b5ef) creates it, and fails if it isn't installed.
RUN if [ "$EMBEDDINGS" = "true" ]; then \
        uv run python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"; \
    fi

# The environment is complete once built: stop `uv run` from syncing it again
# at start-up, which in the light image would install the skipped packages.
ENV UV_NO_SYNC=1

# Copy application source.
COPY app/       ./app/
COPY alembic/   ./alembic/
COPY alembic.ini .
COPY start.sh   .
COPY scripts/   ./scripts/

RUN chmod +x start.sh \
    && mkdir -p logs

# Coolify routes external HTTPS traffic to this port via its proxy.
EXPOSE 8000

# Default: run DB migrations then start the API.
# Override CMD in the Coolify worker service to run Celery instead.
CMD ["./start.sh"]
