"""Tier 3 optional local OCR/document-intelligence adapter (Docling / MinerU / PaddleOCR / olmOCR).

Strictly disabled in production Cloud Run (zero PyTorch in prod image). Used for local
development and offline eval benchmarks comparing Tier 1 vs Tier 2 VLM vs Tier 3 local OCR.
"""

import time

import httpx

from app.config import Settings
from app.schemas.ingestion import ParseDiagnostics, ParseResult


async def parse_via_local_ocr(
    file_bytes: bytes,
    filename: str,
    tier1_result: ParseResult,
    settings: Settings,
) -> ParseResult:
    if not settings.local_ocr_enabled or not settings.local_ocr_endpoint:
        raise RuntimeError("Tier 3 local OCR adapter is disabled.")

    start = time.perf_counter()
    async with httpx.AsyncClient(timeout=90.0) as client:
        resp = await client.post(
            settings.local_ocr_endpoint,
            files={"file": (filename, file_bytes)},
        )
        resp.raise_for_status()
        data = resp.json()

    text = str(data.get("markdown") or data.get("text") or "").strip()
    if not text:
        raise RuntimeError("Local OCR adapter returned empty output.")

    annotated = "\n".join(
        f"[P1:L{i}] {line}" if line.strip() else ""
        for i, line in enumerate(text.splitlines(), start=1)
    )
    elapsed_ms = tier1_result.diagnostics.latency_ms + int((time.perf_counter() - start) * 1000)

    diagnostics = ParseDiagnostics(
        tier_used="tier3_local_ocr",
        fallback_triggered=True,
        fallback_reason=", ".join(tier1_result.diagnostics.flags) or "local_ocr_benchmark",
        page_count=tier1_result.diagnostics.page_count,
        char_count=len(text),
        chars_per_page=round(len(text) / max(1, tier1_result.diagnostics.page_count), 1),
        hyperlink_count=len(tier1_result.hyperlinks),
        quality_passed=True,
        flags=tier1_result.diagnostics.flags,
        arabic_detected=tier1_result.diagnostics.arabic_detected,
        latency_ms=elapsed_ms,
        warnings=tier1_result.diagnostics.warnings,
    )
    return ParseResult(
        markdown=annotated,
        raw_text=text,
        hyperlinks=list(tier1_result.hyperlinks),
        diagnostics=diagnostics,
    )
