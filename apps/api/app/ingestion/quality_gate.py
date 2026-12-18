"""Deterministic Quality Gate deciding whether to escalate Tier 1 parses to VLM/OCR."""

import re

from app.schemas.ingestion import QualityFlag

# Arabic Unicode ranges: standard letters vs Presentation Forms (often broken in naive PDF extract)
_ARABIC_BASIC = re.compile(r"[\u0600-\u06FF]")
_ARABIC_PRES_FORMS = re.compile(r"[\uFB50-\uFDFF\uFE70-\uFEFF]")
_REPLACEMENT_CHAR = re.compile(r"[\uFFFD\x00]")
_URL_RE = re.compile(r"(https?://\S+|www\.\S+)")
# Heuristic: lines with huge internal whitespace gaps often indicate multi-column flattening
_WIDE_GAP_LINE = re.compile(r"\S {4,}\S")
# Common reversed/isolated Arabic artifacts or broken ligature spacing
_ISOLATED_ARABIC = re.compile(r"(?:[\u0621-\u064A]\s){4,}[\u0621-\u064A]")


def evaluate_parse_quality(
    text: str,
    *,
    page_count: int = 1,
    image_count: int = 0,
    deep_vision_requested: bool = False,
) -> tuple[bool, list[QualityFlag], bool, list[str]]:
    """Evaluate Tier 1 extracted text and return (passed, flags, arabic_detected, warnings)."""
    flags: list[QualityFlag] = []
    warnings: list[str] = []

    pages = max(1, page_count)
    stripped = text.strip()
    char_count = len(stripped)
    chars_per_page = char_count / pages

    arabic_chars = len(_ARABIC_BASIC.findall(stripped))
    pres_form_chars = len(_ARABIC_PRES_FORMS.findall(stripped))
    arabic_detected = (arabic_chars + pres_form_chars) > 15

    # 1. Image-only / scanned PDF
    if char_count < 80:
        flags.append("image_only_or_scanned")
        warnings.append(
            f"Only {char_count} characters extracted across {pages} page(s); likely scanned/image-only."
        )
    elif chars_per_page < 220:
        # 2. Low text density (e.g., partial scan or graphic-only slide CV)
        flags.append("low_text_density")
        warnings.append(
            f"Low text density ({chars_per_page:.0f} chars/page). Layout may rely on graphics."
        )

    # 3. Graphic-heavy Canva/Figma-style layout
    if image_count >= 4 and chars_per_page < 900:
        flags.append("graphic_heavy_layout")
        warnings.append(
            f"Detected {image_count} embedded images with sparse text; visual layout may hold key info."
        )

    # 4. Garbled encoding / replacement chars / CID artifacts
    bad_chars = len(_REPLACEMENT_CHAR.findall(stripped))
    cid_artifacts = len(re.findall(r"\(cid:\d+\)", stripped))
    if bad_chars >= 3 or cid_artifacts >= 3:
        flags.append("garbled_encoding")
        warnings.append(
            f"Detected encoding artifacts ({bad_chars} replacement chars, {cid_artifacts} CID tokens)."
        )

    # 5. Broken Arabic Unicode shaping / reversed RTL ordering
    if pres_form_chars >= 5:
        total_ar = max(1, arabic_chars + pres_form_chars)
        if (pres_form_chars / total_ar) > 0.25:
            flags.append("broken_arabic_shaping")
            warnings.append(
                "Arabic presentation-form glyphs detected; standard visual parsing recommended."
            )
    if arabic_detected and len(_ISOLATED_ARABIC.findall(stripped)) >= 2:
        flags.append("reversed_rtl_order")
        warnings.append(
            "Isolated/spaced Arabic character sequences detected; RTL reading order may be broken."
        )

    # 6. Multi-column interleaving heuristic
    lines = [ln for ln in stripped.splitlines() if ln.strip()]
    if len(lines) >= 12:
        wide_gap_lines = sum(1 for ln in lines if _WIDE_GAP_LINE.search(_URL_RE.sub("", ln)))
        if (wide_gap_lines / len(lines)) > 0.28:
            flags.append("multi_column_interleaving")
            warnings.append(
                "High proportion of wide-gapped lines suggests multi-column text interleaving."
            )

    # Dedupe while preserving order
    unique_flags: list[QualityFlag] = list(dict.fromkeys(flags))
    passed = len(unique_flags) == 0

    if deep_vision_requested:
        if "user_requested_deep_vision" not in unique_flags:
            unique_flags.append("user_requested_deep_vision")
        passed = False
        warnings.append("Deep Vision Parse was requested explicitly.")

    return passed, unique_flags, arabic_detected, warnings
