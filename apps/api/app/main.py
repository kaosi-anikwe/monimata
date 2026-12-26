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

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from rich.console import Console
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.core.config import settings
from app.core.deps import require_access
from app.core.limiter import limiter
from app.core.logging_config import configure_logging
from app.core.min_version import MinAppVersionMiddleware

# Import registers SQLAlchemy event listeners on Transaction (insert/update/delete).

configure_logging(log_dir=settings.LOG_DIR, log_level=settings.LOG_LEVEL)

import logging  # noqa: E402 — after configure_logging

_startup_logger = logging.getLogger(__name__)


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Warm caches and run any pre-flight setup before the server starts accepting requests."""
    from app.core.database import SessionLocal
    from app.core.redis_client import warm_nudge_rule_cache

    db = SessionLocal()
    try:
        warm_nudge_rule_cache(db)
    except Exception:
        _startup_logger.warning(
            "warm_nudge_rule_cache failed at startup — workers will rebuild on first miss",
            exc_info=True,
        )
    finally:
        db.close()

    yield
    # Shutdown — nothing to clean up


# Initialise Sentry before importing routers so every module is instrumented.
if settings.SENTRY_DSN:
    from app.core.sentry import init_sentry

    init_sentry(settings.SENTRY_DSN, settings.SENTRY_TRACES_SAMPLE_RATE)

from app.routers import (  # noqa: E402
    accounts,
    ai,
    alerts,
    budget,
    categories,
    erasure,
    help,
    income,
    nudges,
    plans,
    priorities,
    reports,
    review,
    streak,
    together,
    transactions,
    uploads,
    webhooks,
    ws,
)

_console = Console(stderr=True)

_redoc_url = None if settings.ENV == "production" else "/redoc"
_openapi_url = None if settings.ENV == "production" else "/openapi.json"

app = FastAPI(
    title="MoniMata API",
    description="Zero-based budgeting for Nigerians — Every Kobo, Accounted For.",
    version="0.3.0",
    docs_url=None,  # replaced by custom endpoint below
    redoc_url=_redoc_url,
    openapi_url=_openapi_url,
    lifespan=_lifespan,
)

# ── Custom Swagger UI with default headers ──────────────────────────────────
# Injects X-App-Version and X-App-Platform into every request made from the
# interactive docs so the MinAppVersionMiddleware doesn't block them.
if settings.ENV != "production":
    from fastapi.openapi.docs import get_swagger_ui_html
    from fastapi.responses import HTMLResponse

    @app.get("/docs", include_in_schema=False)
    async def custom_swagger_ui() -> HTMLResponse:
        base = get_swagger_ui_html(
            openapi_url=app.openapi_url or "/openapi.json",
            title=f"{app.title} — Swagger UI",
        )
        # Inject a requestInterceptor as live JS (not a JSON string) into the
        # SwaggerUIBundle config so every request carries the required headers.
        patched = (
            bytes(base.body)
            .decode()
            .replace(
                "presets: [",
                "requestInterceptor: (req) => {"
                " req.headers['X-App-Version'] = '99.0.0';"
                " req.headers['X-App-Platform'] = 'android';"
                " return req;"
                " },\n    presets: [",
            )
        )
        return HTMLResponse(patched)


app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    MinAppVersionMiddleware,
    min_version=settings.MIN_APP_VERSION,
    android_url=settings.APP_UPDATE_URL_ANDROID,
    ios_url=settings.APP_UPDATE_URL_IOS,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Open: the questionnaire's starter plan (before sign-up) and bank alerts,
# which arrive from the bank whether or not the user is subscribed.
app.include_router(plans.templates_router, prefix="/plan-templates", tags=["plans"])
# Supported banks is open; the Gmail filter guards itself.
app.include_router(accounts.user_router, prefix="/accounts", tags=["accounts"])
app.include_router(accounts.banks_router, prefix="/banks", tags=["accounts"])
app.include_router(alerts.router, prefix="/alerts", tags=["alerts"])
app.include_router(webhooks.router, prefix="/webhooks", tags=["webhooks"])
# A phone registers for push at sign-in and leaves at sign-out, with or
# without access.
app.include_router(nudges.devices_router, prefix="/devices", tags=["nudges"])

# A push's Confirm button on an iPhone, which has a pass in place of a sign-in.
app.include_router(review.pushes_router, prefix="/pushes", tags=["review"])
# Files shared from other apps, which also come with a pass.
app.include_router(uploads.shared_router, prefix="/shared-files", tags=["uploads"])

# Guides and answers, for anyone: the website has them too.
app.include_router(help.router, prefix="/help", tags=["help"])

# For the auth hub, with a token only it can sign: a user deleted their account.
app.include_router(erasure.router)

# Per user: needs access. The plans router guards its own routes.
ACCESS = [Depends(require_access)]
app.include_router(plans.router, prefix="/plans", tags=["plans"])
app.include_router(nudges.router, prefix="/nudges", tags=["nudges"], dependencies=ACCESS)
app.include_router(streak.router, prefix="/streak", tags=["streak"], dependencies=ACCESS)
app.include_router(ai.router, prefix="/ai", tags=["ai"], dependencies=ACCESS)

# Inside a plan (ADR 0005): each route resolves {plan_id} with get_current_plan,
# which also checks the plan's owner has access.
PLAN = "/plans/{plan_id}"
# These guard themselves: joining, leaving and handing over need no subscription.
app.include_router(together.router, prefix=PLAN, tags=["together"])
app.include_router(together.invites_router, prefix="/invites", tags=["together"])
app.include_router(accounts.router, prefix=f"{PLAN}/accounts", tags=["accounts"])
app.include_router(transactions.router, prefix=f"{PLAN}/transactions", tags=["transactions"])
app.include_router(review.router, prefix=f"{PLAN}/review", tags=["review"])
app.include_router(budget.router, prefix=f"{PLAN}/budget", tags=["budget"])
app.include_router(income.router, prefix=f"{PLAN}/income", tags=["plans"])
app.include_router(priorities.router, prefix=f"{PLAN}/top-priorities", tags=["plans"])
app.include_router(categories.router, prefix=f"{PLAN}/categories", tags=["categories"])
app.include_router(categories.groups_router, prefix=f"{PLAN}/category-groups", tags=["categories"])
app.include_router(reports.router, prefix=f"{PLAN}/reports", tags=["reports"])
app.include_router(uploads.router, prefix=f"{PLAN}/uploads", tags=["uploads"])
app.include_router(ws.router, tags=["websocket"])


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=429, content={"detail": str(exc)})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Render unhandled exceptions with Rich and return a safe 500 response."""
    _console.print_exception(max_frames=5, show_locals=False, word_wrap=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "monimata-api"}
