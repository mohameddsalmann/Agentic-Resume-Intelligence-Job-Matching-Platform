"""Privacy & account data controls (one-click delete my data)."""

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.config import Settings, get_settings
from app.db import delete_all_user_data, has_inflight_session
from app.dependencies import AuthenticatedUser, get_current_user, require_db_pool

router = APIRouter(prefix="/api/v1/account", tags=["account"])


@router.delete("/data")
async def delete_my_data(
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    pool = require_db_pool(request)
    if await has_inflight_session(pool, user_id=user.user_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A tailoring run is still processing. Wait a moment and retry deleting your data.",
        )
    summary = await delete_all_user_data(pool, user_id=user.user_id, settings=settings)
    return {"deleted": True, **summary}
