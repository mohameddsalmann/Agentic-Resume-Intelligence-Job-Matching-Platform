"""Schemas for the verified Master Profile (INTERRUPT 1 entity)."""

from typing import Literal

from pydantic import BaseModel, Field

FieldVerificationStatus = Literal["source_confirmed", "user_edited", "missing", "needs_review"]


class SourceSpan(BaseModel):
    page: int | None = None
    line: int | None = None
    quote: str = ""


class ContactInfo(BaseModel):
    full_name: str = ""
    headline: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    github: str = ""
    portfolio: str = ""
    status: dict[str, FieldVerificationStatus] = Field(default_factory=dict)


class BulletItem(BaseModel):
    id: str
    text: str
    source_span: SourceSpan = Field(default_factory=SourceSpan)
    verified: bool = True


class ExperienceItem(BaseModel):
    id: str
    company: str
    title: str
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    bullets: list[BulletItem] = Field(default_factory=list)
    verified: bool = True
    source_span: SourceSpan = Field(default_factory=SourceSpan)


class ProjectItem(BaseModel):
    id: str
    name: str
    url: str = ""
    description: str = ""
    technologies: list[str] = Field(default_factory=list)
    bullets: list[BulletItem] = Field(default_factory=list)
    verified: bool = True


class EducationItem(BaseModel):
    id: str
    institution: str
    degree: str
    field: str = ""
    start_date: str = ""
    end_date: str = ""
    gpa: str = ""
    verified: bool = True


class CandidateProfile(BaseModel):
    contact: ContactInfo = Field(default_factory=ContactInfo)
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    years_experience: float | None = None
    missing_fields: list[str] = Field(default_factory=list)


def compute_completeness(profile: CandidateProfile) -> int:
    checks = [
        bool(profile.contact.full_name.strip()),
        bool(profile.contact.email.strip()),
        bool(profile.contact.location.strip()),
        bool(profile.contact.linkedin.strip() or profile.contact.github.strip()),
        bool(profile.summary.strip()),
        len(profile.skills) >= 3,
        len(profile.experience) >= 1,
        any(len(e.bullets) >= 1 for e in profile.experience),
        len(profile.education) >= 1,
    ]
    return round(100 * sum(checks) / len(checks))
