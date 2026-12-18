"""Schemas for Job Description requirements and deterministic coverage scoring."""

from typing import Literal

from pydantic import BaseModel, Field

RequirementPriority = Literal["must_have", "nice_to_have"]
MatchStatus = Literal["matched", "partial", "missing"]


class JDRequirement(BaseModel):
    id: str
    label: str
    category: Literal["skill", "experience", "domain", "education", "responsibility"] = "skill"
    priority: RequirementPriority = "must_have"
    jd_quote: str = ""


class JDAnalysis(BaseModel):
    role_title: str = ""
    company_name: str = ""
    seniority: str = ""
    location_note: str = ""
    requirements: list[JDRequirement] = Field(default_factory=list)


class RequirementEvidence(BaseModel):
    requirement_id: str
    label: str
    category: str = "skill"
    priority: RequirementPriority = "must_have"
    status: MatchStatus = "missing"
    verbatim_quote: str = ""
    quote_verified: bool = False
    gap_note: str = ""
    recommended_action: str = ""


class CoverageReport(BaseModel):
    score: int = Field(ge=0, le=100)
    must_have_matched: int = 0
    must_have_partial: int = 0
    must_have_total: int = 0
    nice_to_have_matched: int = 0
    nice_to_have_partial: int = 0
    nice_to_have_total: int = 0
    evidence: list[RequirementEvidence] = Field(default_factory=list)
    unverified_quotes_rejected: int = 0
