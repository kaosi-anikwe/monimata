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

FROM python:3.11-slim

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/

# EMBEDDINGS=false builds a lighter image (several GB smaller) without PyTorch,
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
# PyTorch, its CUDA libraries and sentence-transformers, as listed in uv.lock.
RUN if [ "$EMBEDDINGS" = "true" ]; then \
        uv sync --frozen --no-dev --no-install-project; \
    else \
        uv sync --frozen --no-dev --no-install-project \
            $(sed -nE 's/^name = "(torch|triton|sentence-transformers|nvidia-[a-z0-9-]+)"$/--no-install-package \1/p' uv.lock); \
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
