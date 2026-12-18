"""Unit tests for the deterministic Quality Gate & Tier 1 hyperlink extraction."""

import pymupdf

from app.ingestion.quality_gate import evaluate_parse_quality
from app.ingestion.tier1_fast import detect_file_type, parse_pdf_tier1


def test_clean_english_cv_passes_quality_gate():
    text = ("Senior Python Engineer with 5 years building FastAPI services and PostgreSQL APIs. " * 12)
    passed, flags, arabic, warnings = evaluate_parse_quality(text, page_count=1, image_count=0)
    assert passed is True
    assert flags == []
    assert arabic is False
    assert warnings == []


def test_scanned_image_only_pdf_triggers_vlm_fallback():
    passed, flags, _, _ = evaluate_parse_quality("", page_count=1, image_count=1)
    assert passed is False
    assert "image_only_or_scanned" in flags


def test_broken_arabic_presentation_forms_flagged():
    broken = ("\uFE8D\uFEDF\uFEAE\uFE91\uFEF4\uFE94 " * 20)
    passed, flags, arabic, _ = evaluate_parse_quality(broken, page_count=1, image_count=0)
    assert passed is False
    assert arabic is True
    assert "broken_arabic_shaping" in flags


def test_deep_vision_flag_forces_escalation():
    text = ("Experienced backend engineer building scalable distributed services. " * 15)
    passed, flags, _, _ = evaluate_parse_quality(text, page_count=1, deep_vision_requested=True)
    assert passed is False
    assert "user_requested_deep_vision" in flags


def test_multi_column_wide_gap_interleaving_detected():
    lines = [f"Left Column Text {i}        Right Column Text {i}" for i in range(16)]
    passed, flags, _, _ = evaluate_parse_quality("\n".join(lines), page_count=1)
    assert passed is False
    assert "multi_column_interleaving" in flags


def test_tier1_pdf_extracts_embedded_hyperlinks():
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), "Omar Ahmed - Senior AI Engineer\n" + ("Built FastAPI and RAG systems. " * 12))
    rect = pymupdf.Rect(72, 50, 220, 68)
    page.insert_link({"kind": pymupdf.LINK_URI, "from": rect, "uri": "https://github.com/omar-ahmed"})
    pdf_bytes = doc.tobytes()
    doc.close()

    assert detect_file_type(pdf_bytes, "cv.pdf") == "pdf"
    result = parse_pdf_tier1(pdf_bytes)
    assert result.diagnostics.tier_used == "tier1_pymupdf"
    assert any(h.url == "https://github.com/omar-ahmed" for h in result.hyperlinks)
    assert "[P1:L" in result.markdown
