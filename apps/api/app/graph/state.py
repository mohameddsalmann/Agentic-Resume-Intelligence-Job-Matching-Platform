"""Lean LangGraph CopilotState definition.

SECURITY/MEMORY RULE:
NEVER store raw PDF/DOCX bytes or base64 PNG strings inside CopilotState!
Files live in private Supabase Storage; state holds only object URIs, Markdown,
hyperlinks, and validated Pydantic JSON dicts.
"""

from typing import Any, TypedDict


class CopilotState(TypedDict, total=False):
    session_id: str
    user_id: str
    source_filename: str
    source_file_uri: str
    deep_vision_requested: bool

    # Ingestion outputs (no binary blobs!)
    source_markdown: str
    source_raw_text: str
    hyperlinks: list[dict[str, Any]]
    parse_diagnostics: dict[str, Any]
    page_image_uris: list[str]

    # Master profile (verified at Interrupt 1)
    profile: dict[str, Any]
    completeness_score: int

    # Job Target & Gap Analysis
    target_role: str
    company_name: str
    jd_source_url: str
    jd_raw_text: str
    jd_analysis: dict[str, Any]
    coverage_before: dict[str, Any]
    coverage_after: dict[str, Any]

    # Anti-Fabrication Clarifier Q&A (Interrupt 2)
    clarifying_questions: list[dict[str, Any]]

    # Rewrite + 2-Layer Anti-Fabrication Loop
    tailored_cv: dict[str, Any]
    audit_feedback: list[dict[str, Any]]
    audit_retry_count: int
    audit_passed: bool

    # Final persisted pointer & usage telemetry
    version_id: str
    status: str
    token_usage: dict[str, Any]
    last_error: str
