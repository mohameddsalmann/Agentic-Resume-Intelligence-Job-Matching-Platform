"""FastAPI entrypoint wiring psycopg3 AsyncConnectionPool + LangGraph AsyncPostgresSaver."""

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.memory import MemorySaver
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.config import get_settings
from app.graph.builder import build_copilot_graph
from app.llm.observability import shutdown_langfuse
from app.routes import account, export, sessions, versions

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    pool: AsyncConnectionPool | None = None

    if settings.has_supabase_db:
        conn_kwargs: dict[str, Any] = {
            "autocommit": True,
            "row_factory": dict_row,
            "options": "-c search_path=langgraph,public",
        }
        # CRITICAL: Transaction pooler (PgBouncer) requires prepare_threshold=None (NOT 0!)
        if settings.supabase_db_pool_mode.lower() == "transaction":
            conn_kwargs["prepare_threshold"] = None

        pool = AsyncConnectionPool(
            conninfo=settings.supabase_db_url,
            min_size=1,
            max_size=10,
            kwargs=conn_kwargs,
            open=False,
        )
        await pool.open()
        checkpointer: Any = AsyncPostgresSaver(pool)  # type: ignore[arg-type]
        app.state.db_pool = pool
        app.state.persistence = "postgres"
        logger.info("Connected AsyncPostgresSaver (%s pool mode).", settings.supabase_db_pool_mode)
    else:
        checkpointer = MemorySaver()
        app.state.db_pool = None
        app.state.persistence = "memory"
        logger.warning("SUPABASE_DB_URL not set — using MemorySaver (dev/test only).")

    app.state.graph = build_copilot_graph(checkpointer, settings)
    try:
        yield
    finally:
        shutdown_langfuse(settings)
        if pool is not None:
            await pool.close()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Candidate Copilot API",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-BYOK-API-Key",
            "X-BYOK-Base-URL",
            "X-BYOK-Model",
        ],
    )

    @app.get("/healthz")
    async def healthz() -> dict[str, object]:
        return {
            "status": "ok",
            "persistence": getattr(app.state, "persistence", "unknown"),
            "env": settings.app_env,
        }

    app.include_router(sessions.router)
    app.include_router(export.router)
    app.include_router(versions.router)
    app.include_router(account.router)
    return app


app = create_app()
