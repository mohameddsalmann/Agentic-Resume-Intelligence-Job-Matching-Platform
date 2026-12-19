"""Session lifecycle, durable HITL interrupt resume, and real SSE streaming endpoints."""

import asyncio
import logging
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile, status
from langgraph.types import Command
from sse_starlette.sse import EventSourceResponse

from app.config import Settings, get_settings
from app.db import (
    claim_processing_lock,
    create_session_row,
    get_latest_version_for_session,
    get_master_profile,
    get_owned_session,
    list_owned_sessions,
    save_cv_version,
    update_session_state,
    upload_private_bytes,
    upsert_master_profile,
)
from app.dependencies import (
    AuthenticatedUser,
    BYOKCredentials,
    enforce_daily_quota,
    get_byok_credentials,
    get_current_user,
    require_db_pool,
)
from app.events import event_bus
from app.ingestion.tier1_fast import detect_file_type
from app.llm.observability import workflow_trace
from app.schemas.ingestion import ParseDiagnostics
from app.schemas.matching import CoverageReport, JDAnalysis
from app.schemas.profile import CandidateProfile
from app.schemas.session import (
    LayoutSettings,
    ResumeClarificationsRequest,
    ResumeProfileRequest,
    SessionStateResponse,
)
from app.schemas.tailoring import ClarifyingQuestion, TailoredCV

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/sessions", tags=["sessions"])


def _extract_pending_interrupt(snapshot: Any) -> tuple[str | None, dict[str, Any]]:
    tasks = getattr(snapshot, "tasks", ()) or ()
    for task in tasks:
        interrupts = getattr(task, "interrupts", ()) or ()
        for intr in interrupts:
            val = getattr(intr, "value", None)
            if isinstance(val, dict):
                return val.get("type"), val
    return None, {}


def _build_state_response(
    session_row: dict[str, Any],
    snapshot: Any,
    version_row: dict[str, Any] | None = None,
) -> SessionStateResponse:
    values = dict(getattr(snapshot, "values", None) or {})
    intr_type, _intr_payload = _extract_pending_interrupt(snapshot)

    parse_diag = values.get("parse_diagnostics")
    profile = values.get("profile")
    jd_analysis = values.get("jd_analysis")
    cov_before = values.get("coverage_before")
    cov_after = values.get("coverage_after")
    questions = values.get("clarifying_questions") or []
    tailored = values.get("tailored_cv")

    # Prefer finalized normalized cv_versions record when available
    if version_row:
        tailored = version_row.get("tailored_cv_json") or tailored
        decisions_map = version_row.get("bullet_decisions_json") or {}
        if isinstance(tailored, dict) and isinstance(tailored.get("bullet_rewrites"), list):
            merged_bullets = []
            for b in tailored["bullet_rewrites"]:
                dec = decisions_map.get(b.get("id"))
                if isinstance(dec, dict):
                    b = {
                        **b,
                        "decision": dec.get("decision", b.get("decision", "pending")),
                        "edited_text": dec.get("edited_text", b.get("edited_text")),
                    }
                merged_bullets.append(b)
            tailored = {**tailored, "bullet_rewrites": merged_bullets}

    return SessionStateResponse(
        session_id=str(session_row["id"]),
        status=session_row["status"],
        target_role=str(values.get("target_role") or session_row.get("target_role") or ""),
        company_name=str(values.get("company_name") or session_row.get("company_name") or ""),
        jd_source_url=str(values.get("jd_source_url") or session_row.get("jd_source_url") or ""),
        jd_raw_text=str(values.get("jd_raw_text") or session_row.get("jd_raw_text") or ""),
        pending_interrupt=intr_type,  # type: ignore[arg-type]
        parse_diagnostics=ParseDiagnostics.model_validate(parse_diag) if parse_diag else None,
        source_markdown=str(values.get("source_markdown") or ""),
        profile=CandidateProfile.model_validate(profile) if profile else None,
        completeness_score=int(values.get("completeness_score") or 0),
        jd_analysis=JDAnalysis.model_validate(jd_analysis) if jd_analysis else None,
        coverage_before=CoverageReport.model_validate(cov_before) if cov_before else None,
        coverage_after=CoverageReport.model_validate(cov_after) if cov_after else None,
        clarifying_questions=[ClarifyingQuestion.model_validate(q) for q in questions],
        tailored_cv=TailoredCV.model_validate(tailored) if tailored else None,
        version_id=str(version_row["id"]) if version_row else None,
        template_id=(
            version_row["template_id"]
            if version_row and version_row.get("template_id") in ("classic_harvard", "modern_minimal")
            else "classic_harvard"
        ),
        layout_settings=(
            LayoutSettings.model_validate(version_row["layout_settings_json"])
            if version_row and version_row.get("layout_settings_json")
            else LayoutSettings()
        ),
        token_usage=dict(values.get("token_usage") or session_row.get("token_usage_json") or {}),
        last_error=session_row.get("last_error"),
    )


async def _run_graph_stream(
    *,
    graph: Any,
    pool: Any,
    settings: Settings,
    session_id: str,
    user_id: str,
    thread_id: str,
    input_data: Any,
    runtime_config: dict[str, Any],
    trace_name: str = "run-copilot-stage",
    feature: str = "cv-tailoring",
    trace_input: dict[str, Any] | None = None,
) -> None:
    """Execute graph step-by-step and publish real LangGraph node updates over SSE."""
    config = {"configurable": {"thread_id": thread_id, **runtime_config}}
    try:
        with workflow_trace(
            settings,
            name=trace_name,
            session_id=session_id,
            user_id=user_id,
            feature=feature,
            tags=["candidate-copilot", feature],
            input_summary=trace_input or {"feature": feature},
            metadata={"thread_id": thread_id},
        ) as root_obs:
            async for chunk in graph.astream(input_data, config=config, stream_mode="updates"):
                if not isinstance(chunk, dict):
                    continue
                for node_name, update in chunk.items():
                    if node_name == "__interrupt__":
                        continue
                    await event_bus.publish(
                        session_id,
                        "node",
                        {"node": node_name, "status": update.get("status") if isinstance(update, dict) else None},
                    )

            snapshot = await graph.aget_state({"configurable": {"thread_id": thread_id}})
            values = dict(getattr(snapshot, "values", None) or {})
            intr_type, _ = _extract_pending_interrupt(snapshot)
            parse_diag = values.get("parse_diagnostics") or {}
            cov_b = values.get("coverage_before") or {}
            cov_a = values.get("coverage_after") or {}

            root_obs.update(
                output={
                    "pending_interrupt": intr_type,
                    "status": (
                        "awaiting_profile_review"
                        if intr_type == "review_profile"
                        else "awaiting_clarification"
                        if intr_type == "clarify_gaps"
                        else "completed"
                    ),
                    "parse_tier": parse_diag.get("tier_used"),
                    "completeness_score": values.get("completeness_score"),
                    "coverage_before": cov_b.get("score"),
                    "coverage_after": cov_a.get("score"),
                    "questions_count": len(values.get("clarifying_questions") or []),
                },
                metadata={"token_usage": values.get("token_usage") or {}},
            )

        if intr_type == "review_profile":
            if values.get("profile"):
                await upsert_master_profile(
                    pool,
                    user_id=user_id,
                    source_file_uri=str(values.get("source_file_uri") or ""),
                    source_filename=str(values.get("source_filename") or ""),
                    parse_diagnostics=parse_diag,
                    profile_json=values["profile"],
                    source_markdown=str(values.get("source_markdown") or ""),
                    hyperlinks=list(values.get("hyperlinks") or []),
                    completeness_score=int(values.get("completeness_score") or 0),
                )
            await update_session_state(
                pool,
                session_id=session_id,
                user_id=user_id,
                status="awaiting_profile_review",
                parse_tier=parse_diag.get("tier_used"),
                token_usage=values.get("token_usage"),
            )
            await event_bus.publish(session_id, "interrupt", {"type": "review_profile"})
        elif intr_type == "clarify_gaps":
            cov_b = values.get("coverage_before") or {}
            await update_session_state(
                pool,
                session_id=session_id,
                user_id=user_id,
                status="awaiting_clarification",
                target_role=values.get("target_role"),
                company_name=values.get("company_name"),
                coverage_before=cov_b.get("score"),
                token_usage=values.get("token_usage"),
            )
            await event_bus.publish(session_id, "interrupt", {"type": "clarify_gaps"})
        else:
            cov_b = values.get("coverage_before") or {}
            cov_a = values.get("coverage_after") or {}
            if values.get("tailored_cv"):
                await save_cv_version(
                    pool,
                    user_id=user_id,
                    session_id=session_id,
                    tailored_cv=values["tailored_cv"],
                    coverage_report=cov_a,
                )
            await update_session_state(
                pool,
                session_id=session_id,
                user_id=user_id,
                status="completed",
                coverage_before=cov_b.get("score"),
                coverage_after=cov_a.get("score"),
                token_usage=values.get("token_usage"),
            )
            await event_bus.publish(session_id, "completed", {"status": "completed"})
    except Exception as exc:
        logger.exception("Workflow execution failed for session %s", session_id)
        await update_session_state(
            pool,
            session_id=session_id,
            user_id=user_id,
            status="failed",
            last_error=str(exc)[:600],
        )
        await event_bus.publish(session_id, "error", {"message": str(exc)[:400]})


@router.get("/master-profile")
async def read_master_profile(
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = require_db_pool(request)
    mp = await get_master_profile(pool, user_id=user.user_id)
    if not mp:
        return {"exists": False}
    profile_json = mp.get("profile_json") or {}
    contact = profile_json.get("contact") if isinstance(profile_json, dict) else {}
    return {
        "exists": True,
        "source_filename": mp.get("source_filename") or "",
        "full_name": (contact or {}).get("full_name") or "",
        "completeness_score": int(mp.get("completeness_score") or 0),
        "updated_at": str(mp.get("updated_at") or ""),
    }


@router.get("")
async def list_sessions(
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = require_db_pool(request)
    rows = await list_owned_sessions(pool, user_id=user.user_id)
    return {"sessions": rows}


@router.post("", status_code=status.HTTP_202_ACCEPTED)
async def create_session(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile | None = File(default=None),
    use_saved_master: bool = Form(default=False),
    target_role: str = Form(default=""),
    company_name: str = Form(default=""),
    jd_source_url: str = Form(default=""),
    jd_raw_text: str = Form(default=""),
    deep_vision: bool = Form(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    byok: BYOKCredentials = Depends(get_byok_credentials),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    pool = request.app.state.db_pool
    if pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured (set SUPABASE_DB_URL).",
        )

    # 0ms Saved Master Profile reuse path
    if use_saved_master and file is None:
        mp = await get_master_profile(pool, user_id=user.user_id)
        if not mp or not mp.get("profile_json"):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No saved Master Profile found yet. Upload a CV first.",
            )
        remaining = await enforce_daily_quota(request, user, byok, settings)
        session_row = await create_session_row(
            pool,
            user_id=user.user_id,
            target_role=target_role[:200],
            company_name=company_name[:200],
            jd_source_url=jd_source_url[:2000],
            jd_raw_text=jd_raw_text[: settings.max_jd_chars],
            source_file_uri=str(mp.get("source_file_uri") or ""),
            deep_vision_requested=False,
        )
        session_id = str(session_row["id"])
        thread_id = str(session_row["thread_id"])
        initial_state: dict[str, Any] = {
            "session_id": session_id,
            "user_id": user.user_id,
            "source_filename": str(mp.get("source_filename") or "master-profile"),
            "source_file_uri": str(mp.get("source_file_uri") or ""),
            "source_markdown": str(mp.get("source_markdown") or ""),
            "hyperlinks": list(mp.get("hyperlinks_json") or []),
            "parse_diagnostics": dict(mp.get("parse_diagnostics_json") or {}),
            "profile": dict(mp["profile_json"]),
            "completeness_score": int(mp.get("completeness_score") or 0),
            "deep_vision_requested": False,
            "target_role": target_role[:200],
            "company_name": company_name[:200],
            "jd_source_url": jd_source_url[:2000],
            "jd_raw_text": jd_raw_text[: settings.max_jd_chars],
            "audit_retry_count": 0,
            "token_usage": {},
        }
        background_tasks.add_task(
            _run_graph_stream,
            graph=request.app.state.graph,
            pool=pool,
            settings=settings,
            session_id=session_id,
            user_id=user.user_id,
            thread_id=thread_id,
            input_data=initial_state,
            runtime_config={
                "byok_api_key": byok.api_key,
                "byok_base_url": byok.base_url,
                "byok_model": byok.model,
            },
            trace_name="ingest-and-extract-cv",
            feature="cv-ingestion",
            trace_input={
                "reused_master": True,
                "target_role": target_role[:200],
                "company_name": company_name[:200],
                "has_upfront_jd": len(jd_raw_text.strip()) >= 40,
            },
        )
        return {"session_id": session_id, "status": "ingesting", "quota_remaining": remaining, "reused_master": True}

    if file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Upload a PDF or DOCX file (or enable use_saved_master).",
        )

    file_bytes = await file.read()
    if len(file_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.max_upload_bytes // (1024 * 1024)} MB limit.",
        )

    filename = file.filename or "resume.pdf"
    try:
        file_type = detect_file_type(file_bytes, filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    remaining = await enforce_daily_quota(request, user, byok, settings)

    content_type = (
        "application/pdf"
        if file_type == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    session_row = await create_session_row(
        pool,
        user_id=user.user_id,
        target_role=target_role[:200],
        company_name=company_name[:200],
        jd_source_url=jd_source_url[:2000],
        jd_raw_text=jd_raw_text[: settings.max_jd_chars],
        deep_vision_requested=deep_vision,
    )
    session_id = str(session_row["id"])
    thread_id = str(session_row["thread_id"])

    # Store original file privately (never public!)
    storage_uri = upload_private_bytes(
        settings,
        path=f"{user.user_id}/{session_id}-source.{file_type}",
        data=file_bytes,
        content_type=content_type,
    )

    async def store_pngs(png_pages: list[bytes]) -> list[str]:
        uris: list[str] = []
        for idx, png in enumerate(png_pages, start=1):
            uri = upload_private_bytes(
                settings,
                path=f"{user.user_id}/{session_id}-page-{idx}.png",
                data=png,
                content_type="image/png",
            )
            if uri:
                uris.append(uri)
        return uris

    initial_state = {
        "session_id": session_id,
        "user_id": user.user_id,
        "source_filename": filename,
        "source_file_uri": storage_uri,
        "deep_vision_requested": deep_vision,
        "target_role": target_role[:200],
        "company_name": company_name[:200],
        "jd_source_url": jd_source_url[:2000],
        "jd_raw_text": jd_raw_text[: settings.max_jd_chars],
        "audit_retry_count": 0,
        "token_usage": {},
    }
    runtime_cfg = {
        "file_bytes": file_bytes,
        "store_pngs": store_pngs,
        "byok_api_key": byok.api_key,
        "byok_base_url": byok.base_url,
        "byok_model": byok.model,
    }
    background_tasks.add_task(
        _run_graph_stream,
        graph=request.app.state.graph,
        pool=pool,
        settings=settings,
        session_id=session_id,
        user_id=user.user_id,
        thread_id=thread_id,
        input_data=initial_state,
        runtime_config=runtime_cfg,
        trace_name="ingest-and-extract-cv",
        feature="cv-ingestion",
        trace_input={
            "reused_master": False,
            "file_type": file_type,
            "file_bytes": len(file_bytes),
            "deep_vision": deep_vision,
            "target_role": target_role[:200],
            "company_name": company_name[:200],
            "has_upfront_jd": len(jd_raw_text.strip()) >= 40,
        },
    )
    return {"session_id": session_id, "status": "ingesting", "quota_remaining": remaining}


@router.get("/{session_id}", response_model=SessionStateResponse)
async def get_session(
    session_id: str,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> SessionStateResponse:
    pool = require_db_pool(request)
    row = await get_owned_session(pool, session_id=session_id, user_id=user.user_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    snapshot = await request.app.state.graph.aget_state(
        {"configurable": {"thread_id": str(row["thread_id"])}}
    )
    version_row = await get_latest_version_for_session(pool, session_id=session_id, user_id=user.user_id)
    return _build_state_response(row, snapshot, version_row)


@router.get("/{session_id}/stream")
async def stream_session(
    session_id: str,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> EventSourceResponse:
    pool = require_db_pool(request)
    row = await get_owned_session(pool, session_id=session_id, user_id=user.user_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    async def generator():
        yield {"event": "snapshot", "data": f'{{"status":"{row["status"]}"}}'}
        async for evt in event_bus.subscribe(session_id):
            if await request.is_disconnected():
                break
            yield evt
            if evt["event"] in ("completed", "error"):
                await asyncio.sleep(0.05)
                break

    return EventSourceResponse(generator())


@router.post("/{session_id}/resume-profile", status_code=status.HTTP_202_ACCEPTED)
async def resume_profile(
    session_id: str,
    body: ResumeProfileRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_user),
    byok: BYOKCredentials = Depends(get_byok_credentials),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    pool = require_db_pool(request)
    row = await get_owned_session(pool, session_id=session_id, user_id=user.user_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    claimed = await claim_processing_lock(
        pool,
        session_id=session_id,
        user_id=user.user_id,
        expected_status="awaiting_profile_review",
        next_status="matching",
        lock_seconds=settings.session_lock_seconds,
    )
    if not claimed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Session is not awaiting profile review or is already processing.",
        )

    await update_session_state(
        pool,
        session_id=session_id,
        user_id=user.user_id,
        release_lock=False,
        target_role=body.target_role,
        company_name=body.company_name,
        jd_raw_text=body.jd_raw_text,
        jd_source_url=body.jd_source_url,
    )

    background_tasks.add_task(
        _run_graph_stream,
        graph=request.app.state.graph,
        pool=pool,
        settings=settings,
        session_id=session_id,
        user_id=user.user_id,
        thread_id=str(row["thread_id"]),
        input_data=Command(resume=body.model_dump()),
        runtime_config={
            "byok_api_key": byok.api_key,
            "byok_base_url": byok.base_url,
            "byok_model": byok.model,
        },
        trace_name="match-and-plan-gaps",
        feature="gap-analysis",
        trace_input={
            "target_role": body.target_role,
            "company_name": body.company_name,
            "has_jd_url": bool(body.jd_source_url),
            "jd_chars": len(body.jd_raw_text or ""),
        },
    )
    return {"session_id": session_id, "status": "matching"}


@router.post("/{session_id}/resume-clarifications", status_code=status.HTTP_202_ACCEPTED)
async def resume_clarifications(
    session_id: str,
    body: ResumeClarificationsRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_user),
    byok: BYOKCredentials = Depends(get_byok_credentials),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    pool = require_db_pool(request)
    row = await get_owned_session(pool, session_id=session_id, user_id=user.user_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    claimed = await claim_processing_lock(
        pool,
        session_id=session_id,
        user_id=user.user_id,
        expected_status="awaiting_clarification",
        next_status="rewriting",
        lock_seconds=settings.session_lock_seconds,
    )
    if not claimed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Session is not awaiting clarification answers or is already processing.",
        )

    background_tasks.add_task(
        _run_graph_stream,
        graph=request.app.state.graph,
        pool=pool,
        settings=settings,
        session_id=session_id,
        user_id=user.user_id,
        thread_id=str(row["thread_id"]),
        input_data=Command(resume=body.model_dump()),
        runtime_config={
            "byok_api_key": byok.api_key,
            "byok_base_url": byok.base_url,
            "byok_model": byok.model,
        },
        trace_name="tailor-and-audit-cv",
        feature="cv-tailoring",
        trace_input={
            "answers_submitted": len(body.answers),
            "answered_count": sum(1 for a in body.answers if not a.skipped and (a.answer or "").strip()),
            "skipped_count": sum(1 for a in body.answers if a.skipped),
        },
    )
    return {"session_id": session_id, "status": "rewriting"}
