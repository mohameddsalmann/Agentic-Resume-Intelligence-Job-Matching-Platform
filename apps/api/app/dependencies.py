"""Authentication, BYOK extraction, and quota enforcement dependencies."""

from dataclasses import dataclass
from functools import lru_cache

import jwt
from fastapi import Depends, Header, HTTPException, Request, status
from jwt import PyJWKClient

from app.config import Settings, get_settings
from app.db import consume_daily_quota
from app.ingestion.jd_fetcher import _validate_public_http_url


@dataclass
class AuthenticatedUser:
    user_id: str
    is_anonymous: bool
    email: str = ""


@dataclass
class BYOKCredentials:
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None

    @property
    def active(self) -> bool:
        return bool(self.api_key)


def get_byok_credentials(
    x_byok_api_key: str | None = Header(default=None),
    x_byok_base_url: str | None = Header(default=None),
    x_byok_model: str | None = Header(default=None),
) -> BYOKCredentials:
    """Extract optional per-request BYOK headers (strictly ephemeral, never persisted/logged)."""
    key = (x_byok_api_key or "").strip() or None
    base_url = (x_byok_base_url or "").strip() or None
    model = (x_byok_model or "").strip() or None
    if base_url:
        if base_url.startswith("http://localhost"):
            pass
        elif base_url.startswith("https://"):
            try:
                _validate_public_http_url(base_url)
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Blocked BYOK base URL: {exc}",
                ) from exc
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="BYOK base URL must use https:// (or http://localhost for local Ollama).",
            )
    return BYOKCredentials(api_key=key, base_url=base_url, model=model)


@lru_cache(maxsize=4)
def _get_jwks_client(supabase_url: str) -> PyJWKClient:
    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)


def _decode_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    try:
        header = jwt.get_unverified_header(token)
        alg = str(header.get("alg") or "")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token header.",
        ) from exc

    try:
        if alg in ("ES256", "RS256") and settings.supabase_url:
            jwks_client = _get_jwks_client(settings.supabase_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
                leeway=30,
            )
        elif alg == "HS256" and settings.supabase_jwt_secret:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
                leeway=30,
            )
        elif not settings.supabase_url and not settings.supabase_jwt_secret:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication is not configured on the server (set SUPABASE_URL).",
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Unsupported token signing algorithm: {alg or 'none'}.",
            )
    except HTTPException:
        raise
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        ) from exc

    sub = str(payload.get("sub") or "")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token is missing user subject claim.",
        )
    return AuthenticatedUser(
        user_id=sub,
        is_anonymous=bool(payload.get("is_anonymous", False)),
        email=str(payload.get("email") or ""),
    )


async def get_current_user(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        if settings.app_env == "development" and not settings.has_supabase_auth:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Supabase Auth JWT required. Configure SUPABASE_JWT_SECRET and sign in.",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authorization token.",
        )
    token = authorization.split(" ", 1)[1].strip()
    return _decode_supabase_jwt(token, settings)


def require_db_pool(request: Request):
    pool = getattr(request.app.state, "db_pool", None)
    if pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured (set SUPABASE_DB_URL).",
        )
    return pool


async def enforce_daily_quota(
    request: Request,
    user: AuthenticatedUser,
    byok: BYOKCredentials,
    settings: Settings,
) -> int | None:
    """Enforce daily Postgres quota unless the user brought their own API key (BYOK)."""
    if byok.active:
        return None
    pool = getattr(request.app.state, "db_pool", None)
    if pool is None:
        return None
    limit = settings.quota_anon_daily_limit if user.is_anonymous else settings.quota_auth_daily_limit
    allowed, remaining = await consume_daily_quota(pool, user_id=user.user_id, limit=limit)
    if not allowed:
        if user.is_anonymous:
            msg = (
                f"Daily free quota reached ({limit}/day). "
                "Sign in with your email (Gmail, Outlook, or any email) in Settings "
                "for 5 runs/day, or add your own API key (BYOK)."
            )
        else:
            msg = (
                f"Daily free quota reached ({limit}/day). "
                "Come back tomorrow or add your own API key in Settings (BYOK) for unlimited runs."
            )
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=msg)
    return remaining
