"""Job description URL fetcher with SSRF protection: Firecrawl -> free trafilatura fallback."""

import ipaddress
import socket
from urllib.parse import urlparse

import httpx

from app.config import Settings


def _validate_public_http_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Job URL must start with http:// or https://.")
    host = parsed.hostname.lower()
    if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        raise ValueError("Refusing to fetch private or local URL.")
    try:
        resolved = socket.getaddrinfo(host, None)
        for entry in resolved:
            ip = ipaddress.ip_address(entry[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                raise ValueError("Refusing to fetch private or internal network address.")
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve job URL host: {host}") from exc
    return raw_url.strip()


_BOILERPLATE_MARKERS = (
    "enable javascript",
    "accept cookies",
    "access denied",
    "verify you are human",
    "cloudflare",
    "please sign in to continue",
)


def validate_jd_text_quality(text: str) -> str:
    """Reject JS-shell, paywall, or cookie-banner extractions before matching."""
    cleaned = text.strip()
    if len(cleaned) < 120:
        raise ValueError(
            "Fetched job posting is too short (possibly JS-rendered or paywalled). Please paste it manually."
        )
    lower = cleaned.lower()
    hits = sum(1 for marker in _BOILERPLATE_MARKERS if marker in lower)
    words = [w for w in lower.split() if len(w) > 2]
    unique_ratio = len(set(words)) / max(1, len(words))
    if hits >= 2 or (hits >= 1 and len(cleaned) < 400) or unique_ratio < 0.25:
        raise ValueError(
            "Fetched page looks like a cookie wall, login gate, or bot check. Please paste the job description manually."
        )
    return cleaned


async def fetch_job_description(url: str, settings: Settings) -> tuple[str, str]:
    """Fetch JD markdown/text from a public URL. Returns (text, source_method)."""
    safe_url = _validate_public_http_url(url)

    # 1. Try Firecrawl if API key is configured
    if settings.firecrawl_api_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.firecrawl.dev/v1/scrape",
                    headers={"Authorization": f"Bearer {settings.firecrawl_api_key}"},
                    json={"url": safe_url, "formats": ["markdown"], "onlyMainContent": True},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    md = str(data.get("data", {}).get("markdown") or "").strip()
                    if len(md) >= 120:
                        return validate_jd_text_quality(md)[: settings.max_jd_chars], "firecrawl"
        except Exception:
            pass

    # 2. Free fallback: httpx + trafilatura (no redirects to prevent SSRF redirect bypass)
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
        resp = await client.get(
            safe_url,
            headers={"User-Agent": "CandidateCopilot/1.0 (+job-description-fetch)"},
        )
        resp.raise_for_status()
        html = resp.text

    import trafilatura

    extracted = (trafilatura.extract(html, include_links=False, include_tables=True) or "").strip()
    validated = validate_jd_text_quality(extracted)
    return validated[: settings.max_jd_chars], "trafilatura"
