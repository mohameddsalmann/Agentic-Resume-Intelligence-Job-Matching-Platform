"""Saved CV version decision persistence (per-bullet Accept/Reject/Edit + layout settings)."""

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.db import update_version_decisions
from app.dependencies import AuthenticatedUser, get_current_user, require_db_pool
from app.schemas.session import UpdateVersionDecisionsRequest

router = APIRouter(prefix="/api/v1/versions", tags=["versions"])


@router.patch("/{version_id}/decisions")
async def patch_version_decisions(
    version_id: str,
    body: UpdateVersionDecisionsRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, object]:
    pool = require_db_pool(request)
    decisions_dict = {k: v.model_dump() for k, v in body.decisions.items()}
    ok = await update_version_decisions(
        pool,
        version_id=version_id,
        user_id=user.user_id,
        template_id=body.template_id,
        layout_settings=body.layout_settings.model_dump() if body.layout_settings else None,
        decisions=decisions_dict if decisions_dict else None,
    )
    if not ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV version not found.")
    return {"ok": True, "version_id": version_id}
