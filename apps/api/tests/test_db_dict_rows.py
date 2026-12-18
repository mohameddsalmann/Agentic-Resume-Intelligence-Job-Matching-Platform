"""Regression tests verifying db.py handles psycopg dict_row connections safely."""

from contextlib import asynccontextmanager
from typing import Any

import pytest

from app.config import Settings
from app.db import consume_daily_quota, delete_all_user_data, save_cv_version


class _FakeDictCursor:
    def __init__(self, responses: list[dict[str, Any] | list[dict[str, Any]] | None]) -> None:
        self._responses = list(responses)
        self.executed: list[tuple[str, Any]] = []
        self.rowcount = 1
        self._current: Any = None

    async def execute(self, sql: str, params: Any = None) -> None:
        self.executed.append((sql, params))
        if self._responses:
            self._current = self._responses.pop(0)
        else:
            self._current = None

    async def fetchone(self) -> dict[str, Any] | None:
        if isinstance(self._current, dict) or self._current is None:
            return self._current
        raise AssertionError(f"Expected dict or None from fetchone, got {type(self._current)}")

    async def fetchall(self) -> list[dict[str, Any]]:
        if isinstance(self._current, list):
            return self._current
        return []


class _FakePool:
    def __init__(self, responses: list[dict[str, Any] | list[dict[str, Any]] | None]) -> None:
        self.cursor = _FakeDictCursor(responses)

    @asynccontextmanager
    async def connection(self):
        pool = self

        class _Conn:
            @asynccontextmanager
            async def cursor(self, row_factory: Any = None):
                yield pool.cursor

        yield _Conn()


@pytest.mark.asyncio
async def test_consume_daily_quota_accepts_dict_row() -> None:
    pool = _FakePool([{"allowed": True, "runs_used": 2, "quota_limit": 5}])
    allowed, remaining = await consume_daily_quota(pool, user_id="u1", limit=5)  # type: ignore[arg-type]
    assert allowed is True
    assert remaining == 3


@pytest.mark.asyncio
async def test_save_cv_version_accepts_dict_row() -> None:
    pool = _FakePool([{"next_ver": 3}, None])
    version_id = await save_cv_version(
        pool,  # type: ignore[arg-type]
        user_id="u1",
        session_id="s1",
        tailored_cv={"summary": "ok"},
        coverage_report={"score": 80},
    )
    assert version_id
    insert_sql, insert_params = pool.cursor.executed[1]
    assert "INSERT INTO public.cv_versions" in insert_sql
    assert insert_params[3] == 3


@pytest.mark.asyncio
async def test_delete_all_user_data_accepts_dict_row() -> None:
    pool = _FakePool(
        [
            [{"thread_id": "t1"}, {"thread_id": "t2"}],
            {"regclass": "langgraph.checkpoints"},
            None,
            {"regclass": "langgraph.checkpoint_blobs"},
            None,
            {"regclass": "langgraph.checkpoint_writes"},
            None,
            None,
            None,
            None,
            None,
            None,
        ]
    )
    settings = Settings(supabase_url="", supabase_service_role_key="")
    summary = await delete_all_user_data(pool, user_id="u1", settings=settings)  # type: ignore[arg-type]
    assert summary["checkpoint_rows_deleted"] == 3
    assert summary["versions_deleted"] == 1
    assert summary["sessions_deleted"] == 1
