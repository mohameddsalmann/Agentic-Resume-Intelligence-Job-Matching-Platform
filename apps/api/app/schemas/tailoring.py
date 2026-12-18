"""Schemas for Anti-Fabrication Clarifier Q&A, Rewrite Audit, and Tailored CV."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.profile import CandidateProfile

AuditViolationCode = Literal[
    "UNGROUNDED_METRIC",
    "UNGROUNDED_DATE",
    "UNGROUNDED_SKILL",
    "UNGROUNDED_ENTITY",
    "UNGROUNDED_QUALIFIER",
    "SCOPE_INFLATION",
    "ATTRIBUTION_SHIFT",
]

SkipReason = Literal["none", "no_experience", "omit", "unsure"]


class ClarifyingQuestion(BaseModel):
    id: str
    requirement_id: str | None = None
    target_section: str = ""
    question: str
    reason: str
    input_type: Literal["single_select", "multi_select", "short_text"] = "short_text"
    options: list[str] = Field(default_factory=list)
    answer: str = ""
    skipped: bool = False
    skip_reason: SkipReason = "none"


class ClarificationResponse(BaseModel):
    question_id: str
    answer: str = ""
    skipped: bool = False
    skip_reason: SkipReason = "none"


class AuditViolation(BaseModel):
    code: AuditViolationCode
    token: str = ""
    explanation: str
    layer: Literal["deterministic", "semantic"] = "deterministic"


class BulletRewrite(BaseModel):
    id: str
    section: Literal["summary", "experience", "project"] = "experience"
    parent_id: str = ""
    parent_label: str = ""
    original: str
    proposed: str
    rationale: str = ""
    source_cv_quote: str = ""
    clarification_ids: list[str] = Field(default_factory=list)
    matched_keywords: list[str] = Field(default_factory=list)
    audit_passed: bool = True
    reverted_to_original: bool = False
    retry_count: int = 0
    violations: list[AuditViolation] = Field(default_factory=list)
    decision: Literal["pending", "accepted", "rejected", "edited"] = "pending"
    edited_text: str | None = None


class TailoredCV(BaseModel):
    summary_original: str = ""
    summary_proposed: str = ""
    summary_rationale: str = ""
    summary_audit_passed: bool = True
    summary_violations: list[AuditViolation] = Field(default_factory=list)
    bullet_rewrites: list[BulletRewrite] = Field(default_factory=list)
    reordered_skills: list[str] = Field(default_factory=list)
    profile: CandidateProfile
    total_reverted: int = 0
    total_flagged: int = 0
