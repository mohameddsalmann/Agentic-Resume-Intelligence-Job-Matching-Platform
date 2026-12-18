"""Layer 1 Deterministic Anti-Fabrication Gate.

Verifies that every metric, percentage, currency, number, year/date, and known tech skill
appearing in a rewritten bullet or summary is grounded in the immutable EvidencePool
(source CV + verified profile + user clarification answers — NEVER the job description).
"""

import re
from dataclasses import dataclass

from app.schemas.profile import CandidateProfile
from app.schemas.tailoring import AuditViolation

# Matches metrics/numbers like 35%, 10k+, $2.5M, 1,200, 99.9%, 3x, 15ms, 24/7
_METRIC_RE = re.compile(
    r"(?:[$€£]\s?\d+(?:[.,]\d+)?[kmbKMB]?|\b\d+(?:[.,]\d+)?\s?(?:%|x\b|X\b|k\+?\b|K\+?\b|m\+?\b|M\+?\b|b\+?\b|B\+?\b|ms\b|sec\b|hrs?\b|days?\b|yrs?\b|years?\b)|\b\d{1,3}(?:,\d{3})+\+?|\b\d+(?:\.\d+)?\+?(?!\w))"
)
_YEAR_RE = re.compile(r"\b(?:19|20)\d{2}\b")

# Curated canonical tech/platform vocabulary to detect newly hallucinated skills
_KNOWN_TECH_TERMS: tuple[str, ...] = (
    "python", "javascript", "typescript", "java", "golang", "rust", "c++", "c#", "ruby", "php", "swift", "kotlin", "scala",
    "react", "next.js", "nextjs", "vue", "angular", "svelte", "tailwind", "redux", "graphql", "grpc", "rest",
    "fastapi", "django", "flask", "spring boot", "express", "nestjs", "node.js", "nodejs",
    "postgresql", "postgres", "mysql", "mongodb", "redis", "elasticsearch", "cassandra", "dynamodb", "sqlite", "supabase",
    "pinecone", "qdrant", "weaviate", "chroma", "chromadb", "milvus", "pgvector", "faiss",
    "aws", "gcp", "azure", "docker", "kubernetes", "k8s", "terraform", "ansible", "helm", "jenkins", "github actions", "gitlab ci",
    "kafka", "rabbitmq", "celery", "airflow", "spark", "databricks", "snowflake", "bigquery", "dbt", "tableau", "power bi",
    "pytorch", "tensorflow", "scikit-learn", "xgboost", "keras", "huggingface", "langchain", "langgraph", "llamaindex",
    "openai", "anthropic", "bedrock", "vllm", "triton", "cuda", "mlflow", "wandb", "langfuse", "opentelemetry", "prometheus", "grafana",
    "stripe", "shopify", "salesforce", "jira", "figma", "playwright", "cypress", "selenium", "jest", "pytest",
)

_WEAK_SOURCE_VERBS = ("assisted", "helped", "supported", "maintained", "participated", "shadowed", "contributed")
_STRONG_INFLATION_VERBS = ("architected", "spearheaded", "founded", "invented", "revolutionized", "single-handedly", "owned")
# High-signal technical qualifiers that must NOT be injected into a bullet unless grounded
_MATERIAL_QUALIFIERS = (
    "regression", "automated", "production", "enterprise", "real-time", "realtime",
    "distributed", "scalable", "high-availability", "zero-downtime", "end-to-end", "mission-critical",
)


def _normalize_token(tok: str) -> str:
    return re.sub(r"[\s,]", "", tok.lower()).rstrip("+")


def _extract_metrics_and_numbers(text: str) -> set[str]:
    found: set[str] = set()
    for match in _METRIC_RE.finditer(text):
        raw = match.group(0)
        norm = _normalize_token(raw)
        if norm:
            found.add(norm)
            # Also add bare numeric stem for matching "10k+" against "10k" or "10,000"
            digits = re.sub(r"[^0-9.]", "", norm)
            if digits:
                found.add(digits)
    return found


def _extract_tech_terms(text: str) -> set[str]:
    lower = text.lower()
    hits: set[str] = set()
    for term in _KNOWN_TECH_TERMS:
        pattern = r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])"
        if re.search(pattern, lower):
            hits.add(term)
    return hits


@dataclass
class EvidencePool:
    """Immutable factual pool built ONLY from CV + verified profile + user answers."""

    raw_text: str
    normalized_text: str
    numbers: set[str]
    years: set[str]
    tech_terms: set[str]

    @classmethod
    def from_sources(
        cls,
        *,
        source_markdown: str,
        profile: CandidateProfile,
        clarification_answers: list[str] | None = None,
    ) -> "EvidencePool":
        parts = [source_markdown, profile.summary, " ".join(profile.skills)]
        for exp in profile.experience:
            parts.append(f"{exp.company} {exp.title} {exp.start_date} {exp.end_date}")
            parts.extend(b.text for b in exp.bullets)
        for proj in profile.projects:
            parts.append(f"{proj.name} {proj.description} {' '.join(proj.technologies)}")
            parts.extend(b.text for b in proj.bullets)
        for edu in profile.education:
            parts.append(f"{edu.institution} {edu.degree} {edu.field} {edu.start_date} {edu.end_date} {edu.gpa}")
        parts.extend(profile.certifications)
        if clarification_answers:
            parts.extend(clarification_answers)

        combined = "\n".join(parts)
        return cls(
            raw_text=combined,
            normalized_text=combined.lower(),
            numbers=_extract_metrics_and_numbers(combined),
            years=set(_YEAR_RE.findall(combined)),
            tech_terms=_extract_tech_terms(combined),
        )


def audit_rewrite_deterministic(
    *,
    original: str,
    proposed: str,
    pool: EvidencePool,
    local_clarifications: list[str] | None = None,
) -> list[AuditViolation]:
    """Check proposed text strictly against EvidencePool (plus any bullet-scoped user answers)."""
    violations: list[AuditViolation] = []
    local_text = original + "\n" + "\n".join(local_clarifications or [])
    local_numbers = _extract_metrics_and_numbers(local_text)

    # 1. Years / dates must exist in the verified pool
    proposed_years = set(_YEAR_RE.findall(proposed))
    for yr in sorted(proposed_years - pool.years):
        violations.append(
            AuditViolation(
                code="UNGROUNDED_DATE",
                token=yr,
                explanation=f"Year '{yr}' does not appear in your source CV or answers.",
                layer="deterministic",
            )
        )

    # 2. Numbers, percentages, and metrics must exist in the ORIGINAL bullet / linked answers
    #    (strict per-bullet attribution prevents moving metrics from the summary onto a job!)
    for match in _METRIC_RE.finditer(proposed):
        raw = match.group(0).strip()
        norm = _normalize_token(raw)
        if norm in proposed_years:
            continue
        # Ignore trivial single-word articles/empty
        stem = re.sub(r"[^0-9.]", "", norm)
        if not stem:
            continue
        in_local = (norm in local_numbers) or (stem in local_numbers)
        if not in_local:
            in_pool = (norm in pool.numbers) or (stem in pool.numbers)
            if in_pool:
                violations.append(
                    AuditViolation(
                        code="ATTRIBUTION_SHIFT",
                        token=raw,
                        explanation=f"Metric '{raw}' exists elsewhere in the CV, not in this bullet's original text or linked answer.",
                        layer="deterministic",
                    )
                )
            else:
                violations.append(
                    AuditViolation(
                        code="UNGROUNDED_METRIC",
                        token=raw,
                        explanation=f"Metric/number '{raw}' was not found in your source CV or clarification answers.",
                        layer="deterministic",
                    )
                )

    # 3. Canonical tech skills must exist in the verified pool
    proposed_skills = _extract_tech_terms(proposed)
    for skill in sorted(proposed_skills - pool.tech_terms):
        violations.append(
            AuditViolation(
                code="UNGROUNDED_SKILL",
                token=skill,
                explanation=f"Skill/tool '{skill}' is not listed in your verified profile, CV, or answers.",
                layer="deterministic",
            )
        )

    # 4. Flag blatant seniority/scope verb inflation when source is clearly supportive
    orig_lower = original.lower()
    prop_lower = proposed.lower()
    if any(re.search(rf"\b{v}\b", orig_lower) for v in _WEAK_SOURCE_VERBS):
        for strong in _STRONG_INFLATION_VERBS:
            if re.search(rf"\b{strong}\b", prop_lower) and not re.search(rf"\b{strong}\b", orig_lower):
                violations.append(
                    AuditViolation(
                        code="SCOPE_INFLATION",
                        token=strong,
                        explanation=f"Verb '{strong}' inflates scope beyond original wording.",
                        layer="deterministic",
                    )
                )

    # 5. Material qualifiers must exist in THIS bullet's original text or linked clarifications
    local_lower = local_text.lower()
    for qual in _MATERIAL_QUALIFIERS:
        pat = r"(?<![a-z0-9])" + re.escape(qual) + r"(?![a-z0-9])"
        if re.search(pat, prop_lower) and not re.search(pat, local_lower):
            violations.append(
                AuditViolation(
                    code="UNGROUNDED_QUALIFIER",
                    token=qual,
                    explanation=f"Qualifier '{qual}' does not appear in this bullet's original text or linked answer.",
                    layer="deterministic",
                )
            )

    # Deduplicate by (code, token)
    seen: set[tuple[str, str]] = set()
    unique: list[AuditViolation] = []
    for v in violations:
        key = (v.code, v.token.lower())
        if key not in seen:
            seen.add(key)
            unique.append(v)
    return unique
