"""Tier 2 multimodal VLM API fallback parser.

Renders PDF pages to PNG via PyMuPDF, optionally persists PNGs in Supabase Storage
(never storing base64 PNGs inside LangGraph state!), invokes a configurable open-weight
or hosted VLM API (e.g., Qwen2.5-VL via OpenRouter), and merges Tier 1 hyperlinks.
"""

import base64
import time

import pymupdf
from openai import AsyncOpenAI

from app.config import Settings
from app.schemas.ingestion import HyperlinkRef, ParseDiagnostics, ParseResult

_VLM_SYSTEM_PROMPT = """You are a precise document-to-Markdown transcriber for CVs/resumes.
Transcribe ALL visible text in faithful human reading order (handle multi-column layouts,
sidebars, tables, and Arabic RTL text accurately).
Preserve section headings, job titles, companies, dates, skills, and bullet points verbatim.
Do NOT summarize, rewrite, translate, or invent any information.
Return Markdown only."""


def render_pdf_pages_png(file_bytes: bytes, max_pages: int = 3, dpi: int = 150) -> list[bytes]:
    """Render up to max_pages of a PDF to PNG bytes using PyMuPDF (no poppler needed)."""
    doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    try:
        pages: list[bytes] = []
        zoom = dpi / 72.0
        matrix = pymupdf.Matrix(zoom, zoom)
        for i in range(min(doc.page_count, max_pages)):
            pix = doc[i].get_pixmap(matrix=matrix, alpha=False)
            pages.append(pix.tobytes("png"))
        return pages
    finally:
        doc.close()


async def parse_pdf_tier2_vlm(
    file_bytes: bytes,
    tier1_result: ParseResult,
    settings: Settings,
    *,
    byok_api_key: str | None = None,
    byok_base_url: str | None = None,
    page_image_uris: list[str] | None = None,
) -> ParseResult:
    """Invoke a configured multimodal VLM endpoint on rendered PNG pages.
    Prefers Google Gemini Vision when GOOGLE_API_KEY is configured (no BYOK override),
    falling back to OpenRouter VLM automatically.
    """
    candidates: list[tuple[str, str, str]] = []
    if byok_api_key:
        candidates.append((byok_api_key, byok_base_url or settings.vlm_base_url, settings.vlm_model))
    if settings.google_api_key:
        candidates.append((settings.google_api_key, settings.google_base_url, settings.google_vlm_model))
    fallback_key = settings.vlm_api_key or settings.openrouter_api_key
    if fallback_key and settings.vlm_base_url:
        candidates.append((fallback_key, settings.vlm_base_url, settings.vlm_model))
    if not candidates:
        raise RuntimeError(
            "Tier 2 VLM fallback is not configured (set GOOGLE_API_KEY, VLM_API_KEY, or OPENROUTER_API_KEY)."
        )

    start = time.perf_counter()
    png_pages = render_pdf_pages_png(file_bytes, max_pages=settings.max_vlm_pages)
    if not png_pages:
        raise RuntimeError("No PDF pages available for VLM transcription.")

    content_parts: list[dict[str, object]] = [
        {"type": "text", "text": f"Transcribe all {len(png_pages)} page(s) of this CV into clean Markdown."}
    ]
    for png in png_pages:
        b64 = base64.b64encode(png).decode("ascii")
        content_parts.append(
            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}}
        )

    messages: list[dict[str, object]] = [
        {"role": "system", "content": _VLM_SYSTEM_PROMPT},
        {"role": "user", "content": content_parts},
    ]

    transcribed = ""
    last_exc: Exception | None = None
    for api_key, base_url, model_name in candidates:
        try:
            client = AsyncOpenAI(api_key=api_key, base_url=base_url, timeout=settings.llm_timeout_seconds)
            response = await client.chat.completions.create(
                model=model_name,
                temperature=0.0,
                messages=messages,  # type: ignore[arg-type]
            )
            transcribed = (response.choices[0].message.content or "").strip()
            if transcribed:
                break
        except Exception as exc:
            last_exc = exc
            continue

    if not transcribed:
        raise RuntimeError(f"VLM returned empty transcription: {last_exc or 'no content'}")

    annotated = "\n".join(
        f"[P1:L{i}] {line}" if line.strip() else ""
        for i, line in enumerate(transcribed.splitlines(), start=1)
    )

    merged_links: list[HyperlinkRef] = list(tier1_result.hyperlinks)
    elapsed_ms = tier1_result.diagnostics.latency_ms + int((time.perf_counter() - start) * 1000)

    diagnostics = ParseDiagnostics(
        tier_used="tier2_vlm",
        fallback_triggered=True,
        fallback_reason=", ".join(tier1_result.diagnostics.flags) or "quality_gate_triggered",
        page_count=tier1_result.diagnostics.page_count,
        char_count=len(transcribed),
        chars_per_page=round(len(transcribed) / max(1, tier1_result.diagnostics.page_count), 1),
        hyperlink_count=len(merged_links),
        quality_passed=True,
        flags=tier1_result.diagnostics.flags,
        arabic_detected=tier1_result.diagnostics.arabic_detected,
        latency_ms=elapsed_ms,
        warnings=tier1_result.diagnostics.warnings,
    )
    return ParseResult(
        markdown=annotated,
        raw_text=transcribed,
        hyperlinks=merged_links,
        diagnostics=diagnostics,
        page_image_uris=page_image_uris or [],
    )
