"""Deterministic JD requirement-coverage scoring with verbatim quote verification.

No LLM arithmetic: the LLM proposes requirement statuses + verbatim quotes; code verifies
every quote actually exists in the candidate source text, rejects unverified quotes, and
computes the weighted score before and after tailoring.
"""

import re
import unicodedata

from app.schemas.matching import CoverageReport, JDAnalysis, RequirementEvidence
from app.schemas.profile import CandidateProfile

MUST_HAVE_WEIGHT = 3.0
NICE_TO_HAVE_WEIGHT = 1.0

_WS_RE = re.compile(r"\s+")
_PUNCT_MAP = str.maketrans({
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u00a0": " ",
})


def normalize_for_match(text: str) -> str:
    norm = unicodedata.normalize("NFKC", text).translate(_PUNCT_MAP).lower()
    norm = re.sub(r"\[p\d+:l\d+\]\s*", "", norm)
    norm = _WS_RE.sub(" ", norm).strip()
    return norm


def build_candidate_corpus(
    source_markdown: str,
    profile: CandidateProfile | None = None,
    clarifications: list[str] | None = None,
) -> str:
    parts: list[str] = [source_markdown]
    if profile is not None:
        parts.append(profile.summary)
        parts.append(" ".join(profile.skills))
        for exp in profile.experience:
            parts.append(f"{exp.title} {exp.company}")
            parts.extend(b.text for b in exp.bullets)
        for proj in profile.projects:
            parts.append(f"{proj.name} {proj.description} {' '.join(proj.technologies)}")
            parts.extend(b.text for b in proj.bullets)
        for edu in profile.education:
            parts.append(f"{edu.degree} {edu.field} {edu.institution}")
        parts.extend(profile.certifications)
    if clarifications:
        parts.extend(clarifications)
    return normalize_for_match("\n".join(parts))


def verify_quote_in_corpus(quote: str, normalized_corpus: str) -> bool:
    norm_quote = normalize_for_match(quote).strip("\"'.,;:- ")
    if len(norm_quote) < 2:
        return False
    if norm_quote in normalized_corpus:
        return True
    # Conservative fallback for minor line-break punctuation differences (require >= 4 tokens, >= 90% overlap)
    tokens = re.findall(r"[a-z0-9\u0600-\u06ff+#.-]+", norm_quote)
    if len(tokens) < 4:
        return False
    corpus_tokens = set(re.findall(r"[a-z0-9\u0600-\u06ff+#.-]+", normalized_corpus))
    hits = sum(1 for t in tokens if t in corpus_tokens)
    return (hits / len(tokens)) >= 0.9


def compute_coverage_report(
    jd: JDAnalysis,
    raw_evidence: list[RequirementEvidence],
    normalized_corpus: str,
) -> CoverageReport:
    """Verify every claimed quote and calculate the deterministic weighted coverage score."""
    evidence_by_id = {ev.requirement_id: ev for ev in raw_evidence}
    verified_list: list[RequirementEvidence] = []
    unverified_rejected = 0

    weighted_sum = 0.0
    total_weight = 0.0

    must_matched = must_partial = must_total = 0
    nice_matched = nice_partial = nice_total = 0

    for req in jd.requirements:
        weight = MUST_HAVE_WEIGHT if req.priority == "must_have" else NICE_TO_HAVE_WEIGHT
        total_weight += weight
        if req.priority == "must_have":
            must_total += 1
        else:
            nice_total += 1

        ev = evidence_by_id.get(req.id)
        if ev is None:
            verified_list.append(
                RequirementEvidence(
                    requirement_id=req.id,
                    label=req.label,
                    category=req.category,
                    priority=req.priority,
                    status="missing",
                    verbatim_quote="",
                    quote_verified=False,
                    gap_note="No matching evidence found in verified profile.",
                    recommended_action=f"Add factual evidence for '{req.label}' only if you have real experience.",
                )
            )
            continue

        status = ev.status
        quote_ok = False
        if status in ("matched", "partial"):
            quote_ok = verify_quote_in_corpus(ev.verbatim_quote, normalized_corpus)
            if not quote_ok:
                # Strict anti-fabrication downgrade: unverified quotes cannot earn coverage points
                status = "missing"
                unverified_rejected += 1
                gap_note = "AI cited a quote that could not be verified verbatim in your CV."
            else:
                gap_note = ev.gap_note
        else:
            gap_note = ev.gap_note

        multiplier = 1.0 if status == "matched" else (0.5 if status == "partial" else 0.0)
        weighted_sum += weight * multiplier

        if req.priority == "must_have":
            if status == "matched":
                must_matched += 1
            elif status == "partial":
                must_partial += 1
        else:
            if status == "matched":
                nice_matched += 1
            elif status == "partial":
                nice_partial += 1

        verified_list.append(
            RequirementEvidence(
                requirement_id=req.id,
                label=req.label,
                category=req.category,
                priority=req.priority,
                status=status,
                verbatim_quote=ev.verbatim_quote if quote_ok else "",
                quote_verified=quote_ok,
                gap_note=gap_note,
                recommended_action=ev.recommended_action,
            )
        )

    score = round(100 * (weighted_sum / total_weight)) if total_weight > 0 else 0
    return CoverageReport(
        score=max(0, min(100, score)),
        must_have_matched=must_matched,
        must_have_partial=must_partial,
        must_have_total=must_total,
        nice_to_have_matched=nice_matched,
        nice_to_have_partial=nice_partial,
        nice_to_have_total=nice_total,
        evidence=verified_list,
        unverified_quotes_rejected=unverified_rejected,
    )
