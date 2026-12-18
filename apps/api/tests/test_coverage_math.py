"""Unit tests for deterministic JD requirement coverage scoring & verbatim quote checks."""

from app.schemas.matching import JDAnalysis, JDRequirement, RequirementEvidence
from app.schemas.profile import BulletItem, CandidateProfile, ExperienceItem
from app.verification.coverage import build_candidate_corpus, compute_coverage_report


def test_weighted_coverage_and_unverified_quote_rejection():
    profile = CandidateProfile(
        skills=["Python", "FastAPI"],
        experience=[
            ExperienceItem(
                id="exp-1",
                company="TechCorp",
                title="Backend Engineer",
                bullets=[BulletItem(id="b-1", text="Built production REST APIs with Python and FastAPI.")],
            )
        ],
    )
    jd = JDAnalysis(
        role_title="Backend Engineer",
        requirements=[
            JDRequirement(id="r1", label="Python & FastAPI", priority="must_have"),
            JDRequirement(id="r2", label="Kubernetes", priority="must_have"),
            JDRequirement(id="r3", label="Docker", priority="nice_to_have"),
        ],
    )
    corpus = build_candidate_corpus("", profile)
    evidence = [
        RequirementEvidence(
            requirement_id="r1",
            label="Python & FastAPI",
            priority="must_have",
            status="matched",
            verbatim_quote="Built production REST APIs with Python and FastAPI.",
        ),
        RequirementEvidence(
            requirement_id="r2",
            label="Kubernetes",
            priority="must_have",
            status="matched",
            # Hallucinated quote not present in CV!
            verbatim_quote="Deployed microservices on Kubernetes EKS clusters.",
        ),
        RequirementEvidence(
            requirement_id="r3",
            label="Docker",
            priority="nice_to_have",
            status="missing",
            verbatim_quote="",
        ),
    ]
    report = compute_coverage_report(jd, evidence, corpus)
    # Weights: r1=3 (matched->3), r2=3 (rejected->0), r3=1 (missing->0). Total=7 -> round(300/7)=43
    assert report.score == 43
    assert report.unverified_quotes_rejected == 1
    assert report.must_have_matched == 1
    assert report.must_have_total == 2
    r2_out = next(e for e in report.evidence if e.requirement_id == "r2")
    assert r2_out.status == "missing"
    assert r2_out.quote_verified is False
