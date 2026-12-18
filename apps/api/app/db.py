"""Supabase Postgres & Storage data-access helpers (strict user_id scoping)."""

import json
import uuid
from typing import Any

from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.config import Settings


async def create_session_row(
    pool: AsyncConnectionPool,
    *,
    user_id: str,
    target_role: str = "",
    company_name: str = "",
    jd_source_url: str = "",
    jd_raw_text: str = "",
    source_file_uri: str = "",
    deep_vision_requested: bool = False,
) -> dict[str, Any]:
    session_id = str(uuid.uuid4())
    thread_id = str(uuid.uuid4())
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            """
            INSERT INTO public.tailor_sessions (
              id, user_id, thread_id, status, target_role, company_name,
              jd_source_url, jd_raw_text, source_file_uri, deep_vision_requested
            )
            VALUES (%s, %s, %s, 'ingesting', %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                session_id,
                user_id,
                thread_id,
                target_role,
                company_name,
                jd_source_url or None,
                jd_raw_text,
                source_file_uri or None,
                deep_vision_requested,
            ),
        )
        row = await cur.fetchone()
    return dict(row) if row else {}


async def get_owned_session(
    pool: AsyncConnectionPool,
    *,
    session_id: str,
    user_id: str,
) -> dict[str, Any] | None:
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "SELECT * FROM public.tailor_sessions WHERE id = %s AND user_id = %s",
            (session_id, user_id),
        )
        row = await cur.fetchone()
    return dict(row) if row else None


async def list_owned_sessions(
    pool: AsyncConnectionPool,
    *,
    user_id: str,
    limit: int = 25,
) -> list[dict[str, Any]]:
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            """
            SELECT id, status, target_role, company_name, coverage_before, coverage_after,
                   parse_tier, created_at, updated_at
            FROM public.tailor_sessions
            WHERE user_id = %s
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (user_id, limit),
        )
        rows = await cur.fetchall()
    return [dict(r) for r in rows]


async def claim_processing_lock(
    pool: AsyncConnectionPool,
    *,
    session_id: str,
    user_id: str,
    expected_status: str,
    next_status: str,
    lock_seconds: int = 120,
) -> bool:
    """Atomically guard resume endpoints against duplicate concurrent submissions."""
    async with pool.connection() as conn, conn.cursor() as cur:
        await cur.execute(
            """
            UPDATE public.tailor_sessions
            SET status = %s,
                processing_lock_until = now() + make_interval(secs => %s),
                last_error = NULL
            WHERE id = %s
              AND user_id = %s
              AND status = %s
              AND (processing_lock_until IS NULL OR processing_lock_until < now())
            RETURNING id
            """,
            (next_status, lock_seconds, session_id, user_id, expected_status),
        )
        row = await cur.fetchone()
    return row is not None


async def update_session_state(
    pool: AsyncConnectionPool,
    *,
    session_id: str,
    user_id: str,
    status: str | None = None,
    release_lock: bool = True,
    last_error: str | None = None,
    target_role: str | None = None,
    company_name: str | None = None,
    jd_raw_text: str | None = None,
    jd_source_url: str | None = None,
    coverage_before: int | None = None,
    coverage_after: int | None = None,
    parse_tier: str | None = None,
    token_usage: dict[str, Any] | None = None,
) -> None:
    sets: list[str] = []
    params: list[Any] = []
    if status is not None:
        sets.append("status = %s")
        params.append(status)
    if release_lock:
        sets.append("processing_lock_until = NULL")
    if last_error is not None:
        sets.append("last_error = %s")
        params.append(last_error)
    if target_role is not None:
        sets.append("target_role = %s")
        params.append(target_role)
    if company_name is not None:
        sets.append("company_name = %s")
        params.append(company_name)
    if jd_raw_text is not None:
        sets.append("jd_raw_text = %s")
        params.append(jd_raw_text)
    if jd_source_url is not None:
        sets.append("jd_source_url = %s")
        params.append(jd_source_url)
    if coverage_before is not None:
        sets.append("coverage_before = %s")
        params.append(coverage_before)
    if coverage_after is not None:
        sets.append("coverage_after = %s")
        params.append(coverage_after)
    if parse_tier is not None:
        sets.append("parse_tier = %s")
        params.append(parse_tier)
    if token_usage is not None:
        sets.append("token_usage_json = %s::jsonb")
        params.append(json.dumps(token_usage))

    if not sets:
        return
    params.extend([session_id, user_id])
    async with pool.connection() as conn, conn.cursor() as cur:
        await cur.execute(
            f"UPDATE public.tailor_sessions SET {', '.join(sets)} WHERE id = %s AND user_id = %s",
            params,
        )


async def upsert_master_profile(
    pool: AsyncConnectionPool,
    *,
    user_id: str,
    source_file_uri: str,
    source_filename: str,
    parse_diagnostics: dict[str, Any],
    profile_json: dict[str, Any],
    source_markdown: str,
    hyperlinks: list[dict[str, Any]],
    completeness_score: int,
) -> None:
    async with pool.connection() as conn, conn.cursor() as cur:
        await cur.execute(
            """
            INSERT INTO public.master_profiles (
              user_id, source_file_uri, source_filename, parse_diagnostics_json,
              profile_json, source_markdown, hyperlinks_json, completeness_score
            )
            VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, %s, %s::jsonb, %s)
            ON CONFLICT (user_id) DO UPDATE SET
              source_file_uri = EXCLUDED.source_file_uri,
              source_filename = EXCLUDED.source_filename,
              parse_diagnostics_json = EXCLUDED.parse_diagnostics_json,
              profile_json = EXCLUDED.profile_json,
              source_markdown = EXCLUDED.source_markdown,
              hyperlinks_json = EXCLUDED.hyperlinks_json,
              completeness_score = EXCLUDED.completeness_score,
              updated_at = now()
            """,
            (
                user_id,
                source_file_uri or None,
                source_filename,
                json.dumps(parse_diagnostics),
                json.dumps(profile_json),
                source_markdown,
                json.dumps(hyperlinks),
                completeness_score,
            ),
        )


async def get_master_profile(pool: AsyncConnectionPool, *, user_id: str) -> dict[str, Any] | None:
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            """
            SELECT source_file_uri, source_filename, parse_diagnostics_json,
                   profile_json, source_markdown, hyperlinks_json,
                   completeness_score, updated_at
            FROM public.master_profiles
            WHERE user_id = %s
            """,
            (user_id,),
        )
        row = await cur.fetchone()
    return dict(row) if row else None


async def save_cv_version(
    pool: AsyncConnectionPool,
    *,
    user_id: str,
    session_id: str,
    tailored_cv: dict[str, Any],
    coverage_report: dict[str, Any],
    template_id: str = "classic_harvard",
) -> str:
    version_id = str(uuid.uuid4())
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "SELECT COALESCE(MAX(version_number), 0) + 1 AS next_ver FROM public.cv_versions WHERE session_id = %s AND user_id = %s",
            (session_id, user_id),
        )
        row = await cur.fetchone()
        next_ver = int(row["next_ver"]) if row else 1
        await cur.execute(
            """
            INSERT INTO public.cv_versions (
              id, user_id, session_id, version_number, template_id,
              tailored_cv_json, coverage_report_json
            )
            VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s::jsonb)
            """,
            (
                version_id,
                user_id,
                session_id,
                next_ver,
                template_id,
                json.dumps(tailored_cv),
                json.dumps(coverage_report),
            ),
        )
    return version_id


async def get_owned_version(
    pool: AsyncConnectionPool,
    *,
    version_id: str,
    user_id: str,
) -> dict[str, Any] | None:
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "SELECT * FROM public.cv_versions WHERE id = %s AND user_id = %s",
            (version_id, user_id),
        )
        row = await cur.fetchone()
    return dict(row) if row else None


async def get_latest_version_for_session(
    pool: AsyncConnectionPool,
    *,
    session_id: str,
    user_id: str,
) -> dict[str, Any] | None:
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            """
            SELECT * FROM public.cv_versions
            WHERE session_id = %s AND user_id = %s
            ORDER BY version_number DESC
            LIMIT 1
            """,
            (session_id, user_id),
        )
        row = await cur.fetchone()
    return dict(row) if row else None


async def update_version_decisions(
    pool: AsyncConnectionPool,
    *,
    version_id: str,
    user_id: str,
    template_id: str | None = None,
    layout_settings: dict[str, Any] | None = None,
    decisions: dict[str, Any] | None = None,
) -> bool:
    sets: list[str] = []
    params: list[Any] = []
    if template_id is not None:
        sets.append("template_id = %s")
        params.append(template_id)
    if layout_settings is not None:
        sets.append("layout_settings_json = %s::jsonb")
        params.append(json.dumps(layout_settings))
    if decisions is not None:
        sets.append("bullet_decisions_json = bullet_decisions_json || %s::jsonb")
        params.append(json.dumps(decisions))
    if not sets:
        return True
    params.extend([version_id, user_id])
    async with pool.connection() as conn, conn.cursor() as cur:
        await cur.execute(
            f"UPDATE public.cv_versions SET {', '.join(sets)} WHERE id = %s AND user_id = %s RETURNING id",
            params,
        )
        row = await cur.fetchone()
    return row is not None


async def consume_daily_quota(
    pool: AsyncConnectionPool,
    *,
    user_id: str,
    limit: int,
) -> tuple[bool, int]:
    """Atomically increment daily quota in Postgres. Returns (allowed, remaining)."""
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "SELECT allowed, runs_used, quota_limit FROM public.try_consume_daily_quota(%s, %s)",
            (user_id, limit),
        )
        row = await cur.fetchone()
    if not row:
        return False, 0
    allowed, runs_used, quota_limit = bool(row["allowed"]), int(row["runs_used"]), int(row["quota_limit"])
    return allowed, max(0, quota_limit - runs_used)


async def has_inflight_session(pool: AsyncConnectionPool, *, user_id: str) -> bool:
    """Block account data wipe while an async background run holds an active processing lock."""
    async with pool.connection() as conn, conn.cursor() as cur:
        await cur.execute(
            """
            SELECT 1 FROM public.tailor_sessions
            WHERE user_id = %s
              AND processing_lock_until IS NOT NULL
              AND processing_lock_until > now()
            LIMIT 1
            """,
            (user_id,),
        )
        return (await cur.fetchone()) is not None


async def delete_all_user_data(
    pool: AsyncConnectionPool,
    *,
    user_id: str,
    settings: Settings,
) -> dict[str, int | bool]:
    """One-click privacy wipe: Storage objects + LangGraph checkpoints + domain tables + Auth user."""
    async with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        await cur.execute(
            "SELECT thread_id::text AS thread_id FROM public.tailor_sessions WHERE user_id = %s",
            (user_id,),
        )
        thread_ids = [r["thread_id"] for r in await cur.fetchall()]

        checkpoints_deleted = 0
        if thread_ids:
            for table in ("checkpoints", "checkpoint_blobs", "checkpoint_writes"):
                await cur.execute(f"SELECT to_regclass('langgraph.{table}') AS regclass")
                reg_row = await cur.fetchone()
                if reg_row and reg_row["regclass"] is not None:
                    await cur.execute(
                        f"DELETE FROM langgraph.{table} WHERE thread_id = ANY(%s)",
                        (thread_ids,),
                    )
                    checkpoints_deleted += cur.rowcount or 0

        await cur.execute("DELETE FROM public.cv_versions WHERE user_id = %s", (user_id,))
        versions_deleted = cur.rowcount or 0
        await cur.execute("DELETE FROM public.achievement_bank WHERE user_id = %s", (user_id,))
        await cur.execute("DELETE FROM public.tailor_sessions WHERE user_id = %s", (user_id,))
        sessions_deleted = cur.rowcount or 0
        await cur.execute("DELETE FROM public.master_profiles WHERE user_id = %s", (user_id,))
        await cur.execute("DELETE FROM public.usage_quotas WHERE user_id = %s", (user_id,))

    storage_deleted = 0
    auth_deleted = False
    if settings.supabase_url and settings.supabase_service_role_key:
        try:
            from supabase import create_client

            sb = create_client(settings.supabase_url, settings.supabase_service_role_key)
            bucket = sb.storage.from_(settings.supabase_storage_bucket)
            objects = bucket.list(user_id) or []
            paths = [f"{user_id}/{obj['name']}" for obj in objects if isinstance(obj, dict) and obj.get("name")]
            if paths:
                bucket.remove(paths)
                storage_deleted = len(paths)
        except Exception:
            pass
        try:
            import httpx

            r = httpx.delete(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users/{user_id}",
                headers={
                    "apikey": settings.supabase_service_role_key,
                    "Authorization": f"Bearer {settings.supabase_service_role_key}",
                },
                timeout=15.0,
            )
            auth_deleted = r.status_code in (200, 204, 404)
        except Exception:
            auth_deleted = False

    return {
        "sessions_deleted": sessions_deleted,
        "versions_deleted": versions_deleted,
        "checkpoint_rows_deleted": checkpoints_deleted,
        "storage_objects_deleted": storage_deleted,
        "auth_user_deleted": auth_deleted,
    }


def upload_private_bytes(
    settings: Settings,
    *,
    path: str,
    data: bytes,
    content_type: str,
) -> str:
    """Upload bytes to private Supabase Storage bucket (never public!). Returns storage URI."""
    if not settings.supabase_url or not settings.supabase_service_role_key:
        return ""
    from supabase import create_client

    sb = create_client(settings.supabase_url, settings.supabase_service_role_key)
    sb.storage.from_(settings.supabase_storage_bucket).upload(
        path=path,
        file=data,
        file_options={"content-type": content_type, "upsert": "true"},
    )
    return f"storage://{settings.supabase_storage_bucket}/{path}"
