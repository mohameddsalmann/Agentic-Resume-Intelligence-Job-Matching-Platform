"""ATS-safe PDF and Markdown export endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response

from app.db import get_latest_version_for_session, get_owned_session
from app.dependencies import AuthenticatedUser, get_current_user, require_db_pool
from app.export.renderer import render_cv_markdown, render_cv_pdf
from app.schemas.session import ExportRequest
from app.schemas.tailoring import TailoredCV

router = APIRouter(prefix="/api/v1/sessions", tags=["export"])


@router.post("/{session_id}/export")
async def export_session_cv(
    session_id: str,
    body: ExportRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    pool = require_db_pool(request)
    session = await get_owned_session(pool, session_id=session_id, user_id=user.user_id)
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    version = await get_latest_version_for_session(pool, session_id=session_id, user_id=user.user_id)
    if not version or not version.get("tailored_cv_json"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No finalized CV version available for export yet.",
        )

    tailored = TailoredCV.model_validate(version["tailored_cv_json"])
    safe_name = (tailored.profile.contact.full_name or "candidate").strip().lower().replace(" ", "-")
    safe_name = "".join(c for c in safe_name if c.isalnum() or c == "-") or "resume"

    if body.format == "markdown":
        md = render_cv_markdown(tailored, decisions=body.decisions)
        return Response(
            content=md.encode("utf-8"),
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}-cv.md"'},
        )

    try:
        pdf_bytes = render_cv_pdf(
            tailored,
            template_id=body.template_id,
            layout=body.layout_settings,
            decisions=body.decisions,
            direction=body.direction,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"PDF export failed: {exc}",
        ) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}-{body.template_id}.pdf"'},
    )
