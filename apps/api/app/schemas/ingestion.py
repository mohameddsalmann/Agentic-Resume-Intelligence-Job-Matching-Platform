"""Schemas for the tiered hybrid CV ingestion router and quality gate."""

from typing import Literal

from pydantic import BaseModel, Field

QualityFlag = Literal[
    "image_only_or_scanned",
    "low_text_density",
    "broken_arabic_shaping",
    "reversed_rtl_order",
    "multi_column_interleaving",
    "garbled_encoding",
    "graphic_heavy_layout",
    "user_requested_deep_vision",
]

ParseTier = Literal["tier1_pymupdf", "tier1_docx", "tier2_vlm", "tier3_local_ocr"]


class HyperlinkRef(BaseModel):
    url: str
    anchor_text: str = ""
    page: int | None = None
    source: Literal["pdf_annotation", "docx_relationship", "inline_regex"] = "pdf_annotation"


class ParseDiagnostics(BaseModel):
    tier_used: ParseTier
    fallback_triggered: bool = False
    fallback_reason: str | None = None
    page_count: int = 1
    char_count: int = 0
    chars_per_page: float = 0.0
    hyperlink_count: int = 0
    quality_passed: bool = True
    flags: list[QualityFlag] = Field(default_factory=list)
    arabic_detected: bool = False
    latency_ms: int = 0
    warnings: list[str] = Field(default_factory=list)


class ParseResult(BaseModel):
    markdown: str
    raw_text: str
    hyperlinks: list[HyperlinkRef] = Field(default_factory=list)
    diagnostics: ParseDiagnostics
    page_image_uris: list[str] = Field(default_factory=list)
