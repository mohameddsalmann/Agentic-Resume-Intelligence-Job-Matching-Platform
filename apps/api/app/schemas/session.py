"""API request/response and SSE event schemas."""

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.ingestion import ParseDiagnostics
from app.schemas.matching import CoverageReport, JDAnalysis
from app.schemas.profile import CandidateProfile
from app.schemas.tailoring import ClarificationResponse, ClarifyingQuestion, TailoredCV

SessionStatus = Literal[
    "ingesting",
    "awaiting_profile_review",
    "matching",
    "awaiting_clarification",
    "rewriting",
    "completed",
    "failed",
]

TemplateId = Literal["classic_harvard", "modern_minimal"]
ExportFormat = Literal["pdf", "markdown"]


class LayoutSettings(BaseModel):
    density: Literal["compact", "normal", "relaxed"] = "normal"
    margins: Literal["narrow", "normal", "wide"] = "normal"
    font_scale: float = Field(default=1.0, ge=0.85, le=1.15)


class ResumeProfileRequest(BaseModel):
    profile: CandidateProfile
    jd_raw_text: str = Field(default="", max_length=15000)
    jd_source_url: str = Field(default="", max_length=2000)
    target_role: str = Field(default="", max_length=200)
    company_name: str = Field(default="", max_length=200)


class ResumeClarificationsRequest(BaseModel):
    answers: list[ClarificationResponse] = Field(default_factory=list)


class BulletDecisionUpdate(BaseModel):
    decision: Literal["pending", "accepted", "rejected", "edited"]
    edited_text: str | None = None


class UpdateVersionDecisionsRequest(BaseModel):
    template_id: TemplateId | None = None
    layout_settings: LayoutSettings | None = None
    decisions: dict[str, BulletDecisionUpdate] = Field(default_factory=dict)


class ExportRequest(BaseModel):
    format: ExportFormat = "pdf"
    template_id: TemplateId = "classic_harvard"
    layout_settings: LayoutSettings = Field(default_factory=LayoutSettings)
    decisions: dict[str, BulletDecisionUpdate] = Field(default_factory=dict)
    direction: Literal["ltr", "rtl"] = "ltr"


class SessionStateResponse(BaseModel):
    session_id: str
    status: SessionStatus
    target_role: str = ""
    company_name: str = ""
    jd_source_url: str = ""
    jd_raw_text: str = ""
    pending_interrupt: Literal["review_profile", "clarify_gaps"] | None = None
    parse_diagnostics: ParseDiagnostics | None = None
    source_markdown: str = ""
    profile: CandidateProfile | None = None
    completeness_score: int = 0
    jd_analysis: JDAnalysis | None = None
    coverage_before: CoverageReport | None = None
    coverage_after: CoverageReport | None = None
    clarifying_questions: list[ClarifyingQuestion] = Field(default_factory=list)
    tailored_cv: TailoredCV | None = None
    version_id: str | None = None
    template_id: TemplateId = "classic_harvard"
    layout_settings: LayoutSettings = Field(default_factory=LayoutSettings)
    token_usage: dict[str, Any] = Field(default_factory=dict)
    last_error: str | None = None
    quota_remaining: int | None = None
