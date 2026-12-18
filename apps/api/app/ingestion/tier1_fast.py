"""Tier 1 fast CV parser: PyMuPDF (pymupdf4llm) for PDF + python-docx for DOCX.

Explicitly extracts embedded hyperlinks (GitHub/LinkedIn/portfolio URLs) which OCR/VLMs
frequently drop or hallucinate, and annotates text lines with [P#:L#] source anchors.
"""

import io
import re
import time

import pymupdf
from docx import Document
from docx.oxml.ns import qn

from app.ingestion.quality_gate import evaluate_parse_quality
from app.schemas.ingestion import HyperlinkRef, ParseDiagnostics, ParseResult

_INLINE_URL_RE = re.compile(
    r"(?:https?://[^\s<>()\[\]]+|(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com)/[^\s<>()\[\],;]+)",
    re.IGNORECASE,
)


def _normalize_url(raw: str) -> str:
    cleaned = raw.strip().rstrip(".,;:")
    if cleaned.lower().startswith("mailto:"):
        return ""
    if not cleaned.lower().startswith(("http://", "https://")):
        return f"https://{cleaned}"
    return cleaned


def _dedupe_links(links: list[HyperlinkRef]) -> list[HyperlinkRef]:
    seen: set[str] = set()
    out: list[HyperlinkRef] = []
    for link in links:
        key = link.url.lower().rstrip("/")
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(link)
    return out


def _annotate_lines(markdown: str, page_num: int = 1) -> str:
    lines = markdown.splitlines()
    return "\n".join(
        f"[P{page_num}:L{idx}] {line}" if line.strip() else ""
        for idx, line in enumerate(lines, start=1)
    )


def _extract_inline_links(text: str, page: int | None = None) -> list[HyperlinkRef]:
    refs: list[HyperlinkRef] = []
    for match in _INLINE_URL_RE.finditer(text):
        url = _normalize_url(match.group(0))
        if url:
            refs.append(HyperlinkRef(url=url, anchor_text=match.group(0), page=page, source="inline_regex"))
    return refs


def detect_file_type(file_bytes: bytes, filename: str) -> str:
    """Validate file type via magic bytes (never trust extension alone)."""
    lower = filename.lower()
    if file_bytes.startswith(b"%PDF-"):
        return "pdf"
    if file_bytes.startswith(b"PK\x03\x04") and lower.endswith(".docx"):
        return "docx"
    raise ValueError("Unsupported file format. Upload a valid PDF or DOCX file (max 5 MB).")


def parse_pdf_tier1(file_bytes: bytes, *, deep_vision_requested: bool = False) -> ParseResult:
    start = time.perf_counter()
    doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    try:
        page_count = doc.page_count
        image_count = 0
        hyperlinks: list[HyperlinkRef] = []
        raw_pages: list[str] = []
        annotated_pages: list[str] = []

        # Attempt pymupdf4llm markdown extraction for structured headings/lists
        md_by_page: list[str] = []
        try:
            import pymupdf4llm

            chunks = pymupdf4llm.to_markdown(doc, page_chunks=True)
            if isinstance(chunks, list) and len(chunks) == page_count:
                md_by_page = [str(c.get("text", "")).strip() for c in chunks]
        except Exception:
            md_by_page = []

        for idx in range(page_count):
            page = doc[idx]
            page_num = idx + 1
            image_count += len(page.get_images(full=False))
            plain = page.get_text("text") or ""
            raw_pages.append(plain)

            page_md = md_by_page[idx] if md_by_page else plain
            annotated_pages.append(_annotate_lines(page_md, page_num))

            # Embedded clickable link annotations (crucial for LinkedIn/GitHub/portfolio icons)
            for link in page.get_links():
                uri = link.get("uri")
                if not uri:
                    continue
                norm = _normalize_url(str(uri))
                if not norm:
                    continue
                rect = link.get("from")
                anchor = page.get_textbox(rect).strip() if rect else ""
                hyperlinks.append(
                    HyperlinkRef(url=norm, anchor_text=anchor[:120], page=page_num, source="pdf_annotation")
                )
            hyperlinks.extend(_extract_inline_links(plain, page=page_num))

        raw_text = "\n\n".join(raw_pages).strip()
        markdown = "\n\n".join(annotated_pages).strip()
        deduped_links = _dedupe_links(hyperlinks)

        passed, flags, arabic_detected, warnings = evaluate_parse_quality(
            raw_text,
            page_count=page_count,
            image_count=image_count,
            deep_vision_requested=deep_vision_requested,
        )

        elapsed_ms = int((time.perf_counter() - start) * 1000)
        char_count = len(raw_text)
        diagnostics = ParseDiagnostics(
            tier_used="tier1_pymupdf",
            fallback_triggered=False,
            page_count=page_count,
            char_count=char_count,
            chars_per_page=round(char_count / max(1, page_count), 1),
            hyperlink_count=len(deduped_links),
            quality_passed=passed,
            flags=flags,
            arabic_detected=arabic_detected,
            latency_ms=elapsed_ms,
            warnings=warnings,
        )
        return ParseResult(markdown=markdown, raw_text=raw_text, hyperlinks=deduped_links, diagnostics=diagnostics)
    finally:
        doc.close()


def parse_docx_tier1(file_bytes: bytes, *, deep_vision_requested: bool = False) -> ParseResult:
    start = time.perf_counter()
    doc = Document(io.BytesIO(file_bytes))
    lines: list[str] = []
    hyperlinks: list[HyperlinkRef] = []

    rels = doc.part.rels
    for paragraph in doc.paragraphs:
        text = paragraph.text.strip()
        if text:
            style_name = (paragraph.style.name or "").lower() if paragraph.style else ""
            if "heading" in style_name:
                lines.append(f"## {text}")
            else:
                lines.append(text)
        # Extract embedded hyperlink relationships inside paragraph XML
        for hl in paragraph._element.findall(qn("w:hyperlink")):
            r_id = hl.get(qn("r:id"))
            if r_id and r_id in rels:
                target = str(rels[r_id].target_ref)
                norm = _normalize_url(target)
                if norm:
                    anchor = "".join(hl.itertext()).strip()
                    hyperlinks.append(
                        HyperlinkRef(url=norm, anchor_text=anchor[:120], page=1, source="docx_relationship")
                    )

    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
            row_text = " | ".join(c for c in cells if c)
            if row_text:
                lines.append(row_text)

    raw_text = "\n".join(lines).strip()
    hyperlinks.extend(_extract_inline_links(raw_text, page=1))
    deduped_links = _dedupe_links(hyperlinks)
    markdown = _annotate_lines(raw_text, page_num=1)

    passed, flags, arabic_detected, warnings = evaluate_parse_quality(
        raw_text,
        page_count=1,
        image_count=0,
        deep_vision_requested=deep_vision_requested,
    )

    elapsed_ms = int((time.perf_counter() - start) * 1000)
    char_count = len(raw_text)
    diagnostics = ParseDiagnostics(
        tier_used="tier1_docx",
        fallback_triggered=False,
        page_count=1,
        char_count=char_count,
        chars_per_page=float(char_count),
        hyperlink_count=len(deduped_links),
        quality_passed=passed,
        flags=flags,
        arabic_detected=arabic_detected,
        latency_ms=elapsed_ms,
        warnings=warnings,
    )
    return ParseResult(markdown=markdown, raw_text=raw_text, hyperlinks=deduped_links, diagnostics=diagnostics)
