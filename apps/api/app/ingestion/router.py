"""HybridIngestionRouter: orchestrates Tier 1 fast path -> Quality Gate -> Tier 2 VLM / Tier 3 OCR."""

import logging
from collections.abc import Awaitable, Callable

from app.config import Settings
from app.ingestion.tier1_fast import detect_file_type, parse_docx_tier1, parse_pdf_tier1
from app.ingestion.tier2_vlm import parse_pdf_tier2_vlm, render_pdf_pages_png
from app.ingestion.tier3_local_stub import parse_via_local_ocr
from app.schemas.ingestion import ParseResult

logger = logging.getLogger(__name__)

# Optional callback to persist rendered VLM PNGs to Supabase Storage and return object URIs
StorePngsCallback = Callable[[list[bytes]], Awaitable[list[str]]]


class HybridIngestionRouter:
    def __init__(self, settings: Settings):
        self.settings = settings

    async def ingest(
        self,
        file_bytes: bytes,
        filename: str,
        *,
        deep_vision_requested: bool = False,
        byok_api_key: str | None = None,
        byok_base_url: str | None = None,
        store_pngs: StorePngsCallback | None = None,
    ) -> ParseResult:
        if len(file_bytes) > self.settings.max_upload_bytes:
            raise ValueError(
                f"File exceeds the {self.settings.max_upload_bytes // (1024 * 1024)} MB limit."
            )

        file_type = detect_file_type(file_bytes, filename)
        if file_type == "docx":
            result = parse_docx_tier1(file_bytes, deep_vision_requested=False)
            return result

        # Tier 1 fast path + embedded hyperlink extraction + Quality Gate
        tier1 = parse_pdf_tier1(file_bytes, deep_vision_requested=deep_vision_requested)
        if tier1.diagnostics.quality_passed and not deep_vision_requested:
            return tier1

        # Optional Tier 3 local OCR adapter (dev/eval ONLY)
        if self.settings.local_ocr_enabled and self.settings.local_ocr_endpoint:
            try:
                return await parse_via_local_ocr(file_bytes, filename, tier1, self.settings)
            except Exception as exc:
                logger.warning("Tier 3 local OCR failed, falling back to Tier 2 VLM: %s", exc)
                tier1.diagnostics.warnings.append(f"Local OCR failed ({exc}); tried VLM fallback.")

        # Tier 2 VLM API fallback
        page_image_uris: list[str] = []
        if store_pngs is not None:
            try:
                pngs = render_pdf_pages_png(file_bytes, max_pages=self.settings.max_vlm_pages)
                page_image_uris = await store_pngs(pngs)
            except Exception as exc:
                logger.warning("Failed storing preview PNGs in Storage: %s", exc)

        try:
            return await parse_pdf_tier2_vlm(
                file_bytes,
                tier1,
                self.settings,
                byok_api_key=byok_api_key,
                byok_base_url=byok_base_url,
                page_image_uris=page_image_uris,
            )
        except Exception as exc:
            # Never fabricate text: return Tier 1 with explicit warning if VLM unavailable
            logger.warning("Tier 2 VLM fallback failed: %s", exc)
            tier1.diagnostics.warnings.append(
                f"VLM Deep Vision parse was requested/triggered but unavailable ({exc}). "
                "Verify the extracted text manually in Stage 3 or configure VLM_API_KEY / BYOK."
            )
            tier1.page_image_uris = page_image_uris
            return tier1
