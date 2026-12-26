# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Alembic env.py — reads DATABASE_URL from environment so alembic.ini placeholder is never used.
"""

from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

# Import all models so their metadata is registered before autogenerate runs
import app.models  # noqa: F401
from alembic import context
from app.core.config import settings
from app.core.database import Base

config = context.config

# Override the sqlalchemy.url from our pydantic settings
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


# The auth hub owns users and subscriptions; this app only maps them.
_TABLES: set[str] = {t.name for t in target_metadata.tables.values()} - {"users", "subscriptions"}


def include_object(object, name, type_, reflected, compare_to):
    if type_ == "table":
        return name in _TABLES
    if hasattr(object, "table") and object.table is not None:
        return object.table.name in _TABLES
    return True


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        version_table="alembic_version",
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            version_table="alembic_version",
            include_object=include_object,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
