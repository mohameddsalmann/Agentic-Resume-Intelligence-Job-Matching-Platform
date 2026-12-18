"""Unit tests for Layer 1 Deterministic Anti-Fabrication Gate."""

from app.schemas.profile import BulletItem, CandidateProfile, ContactInfo, ExperienceItem
from app.verification.deterministic_audit import EvidencePool, audit_rewrite_deterministic


def _sample_profile() -> CandidateProfile:
    return CandidateProfile(
        contact=ContactInfo(full_name="Omar Ahmed", email="omar@example.com"),
        summary="AI Engineer with 4 years building Python services serving 50k users.",
        skills=["Python", "FastAPI", "PostgreSQL", "Docker"],
        experience=[
            ExperienceItem(
                id="exp-1",
                company="TechCorp",
                title="AI Engineer",
                start_date="2022",
                end_date="Present",
                bullets=[
                    BulletItem(id="b-1", text="Maintained FastAPI REST service handling 10k requests/day."),
                    BulletItem(id="b-2", text="Assisted team with PostgreSQL query optimization."),
                ],
            )
        ],
    )


def test_clean_faithful_rewrite_passes():
    profile = _sample_profile()
    pool = EvidencePool.from_sources(source_markdown="", profile=profile)
    viols = audit_rewrite_deterministic(
        original="Maintained FastAPI REST service handling 10k requests/day.",
        proposed="Maintained and improved FastAPI REST service handling 10k requests/day.",
        pool=pool,
    )
    assert viols == []


def test_invented_percentage_and_skill_are_caught():
    profile = _sample_profile()
    pool = EvidencePool.from_sources(source_markdown="", profile=profile)
    viols = audit_rewrite_deterministic(
        original="Maintained FastAPI REST service handling 10k requests/day.",
        proposed="Reduced latency by 45% using Kubernetes and Kafka across 10k requests/day.",
        pool=pool,
    )
    codes = {(v.code, v.token.lower()) for v in viols}
    assert ("UNGROUNDED_METRIC", "45%") in codes
    assert ("UNGROUNDED_SKILL", "kubernetes") in codes
    assert ("UNGROUNDED_SKILL", "kafka") in codes


def test_attribution_shift_from_summary_is_caught():
    profile = _sample_profile()
    pool = EvidencePool.from_sources(source_markdown="", profile=profile)
    viols = audit_rewrite_deterministic(
        original="Maintained FastAPI REST service handling 10k requests/day.",
        proposed="Maintained FastAPI REST service serving 50k users.",
        pool=pool,
    )
    assert any(v.code == "ATTRIBUTION_SHIFT" and "50k" in v.token.lower() for v in viols)


def test_user_clarification_answer_grounds_metric_legitimately():
    profile = _sample_profile()
    answer = "I cut p95 latency by 30% using Redis caching."
    pool = EvidencePool.from_sources(
        source_markdown="", profile=profile, clarification_answers=[answer]
    )
    viols = audit_rewrite_deterministic(
        original="Maintained FastAPI REST service handling 10k requests/day.",
        proposed="Optimized FastAPI REST service with Redis caching, cutting p95 latency by 30%.",
        pool=pool,
        local_clarifications=[answer],
    )
    assert viols == []


def test_scope_inflation_caught():
    profile = _sample_profile()
    pool = EvidencePool.from_sources(source_markdown="", profile=profile)
    viols = audit_rewrite_deterministic(
        original="Assisted team with PostgreSQL query optimization.",
        proposed="Architected PostgreSQL query optimization across the platform.",
        pool=pool,
    )
    assert any(v.code == "SCOPE_INFLATION" and v.token == "architected" for v in viols)


def test_ungrounded_year_caught():
    profile = _sample_profile()
    pool = EvidencePool.from_sources(source_markdown="", profile=profile)
    viols = audit_rewrite_deterministic(
        original="Maintained FastAPI REST service handling 10k requests/day.",
        proposed="Maintained FastAPI REST service since 2018 handling 10k requests/day.",
        pool=pool,
    )
    assert any(v.code == "UNGROUNDED_DATE" and v.token == "2018" for v in viols)


def test_ungrounded_qualifiers_regression_automated_production_caught():
    """Locks Round 1 council catch: unsupported qualifiers must be rejected deterministically."""
    profile = _sample_profile()
    pool = EvidencePool.from_sources(source_markdown="", profile=profile)
    viols = audit_rewrite_deterministic(
        original="Maintained FastAPI REST APIs handling 10k+ requests/day with pytest checks.",
        proposed="Maintained production FastAPI REST APIs handling 10k+ requests/day with automated pytest regression checks.",
        pool=pool,
    )
    caught = {(v.code, v.token.lower()) for v in viols}
    assert ("UNGROUNDED_QUALIFIER", "production") in caught
    assert ("UNGROUNDED_QUALIFIER", "automated") in caught
    assert ("UNGROUNDED_QUALIFIER", "regression") in caught
