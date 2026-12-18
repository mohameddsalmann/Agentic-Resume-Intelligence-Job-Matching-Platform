"""One-time setup script to initialize LangGraph AsyncPostgresSaver tables.

Run manually during deployment or schema setup (never per HTTP request):
    uv run python scripts/init_checkpointer.py

Requires SUPABASE_DB_URL in environment (use Supabase Session Pooler for IPv4).
If connecting through PgBouncer Transaction Pooler, set SUPABASE_DB_POOL_MODE=transaction
so prepare_threshold=None is passed to psycopg3.
"""

import asyncio
import os
import sys

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg import AsyncConnection


async def main() -> None:
    db_url = os.environ.get("SUPABASE_DB_URL")
    if not db_url:
        print("ERROR: SUPABASE_DB_URL is not set.", file=sys.stderr)
        sys.exit(1)

    pool_mode = os.environ.get("SUPABASE_DB_POOL_MODE", "session").lower()
    kwargs: dict[str, object] = {
        "autocommit": True,
        "options": "-c search_path=langgraph,public",
    }
    if pool_mode == "transaction":
        kwargs["prepare_threshold"] = None

    print(f"Initializing LangGraph checkpoint tables in schema 'langgraph' ({pool_mode} mode)...")
    async with await AsyncConnection.connect(db_url, **kwargs) as conn:
        await conn.execute("CREATE SCHEMA IF NOT EXISTS langgraph")
        await conn.execute("REVOKE ALL ON SCHEMA langgraph FROM PUBLIC, anon, authenticated")
        saver = AsyncPostgresSaver(conn)
        await saver.setup()
    print("Done. LangGraph checkpoint tables are ready.")


if __name__ == "__main__":
    asyncio.run(main())
