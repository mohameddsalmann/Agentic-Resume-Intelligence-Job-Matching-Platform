"""Layer 2 LLM Semantic Anti-Fabrication Auditor.

Catches subtler exaggerations (scope inflation, attribution shifts, implied ownership)
that pass deterministic token matching.
"""

from pydantic import BaseModel, Field

from app.llm.client import LLMRouter, TokenUsageTracker
from app.llm.prompts import SEMANTIC_AUDIT_SYSTEM
from app.llm.structured import generate_structured
from app.schemas.tailoring import AuditViolation


class SemanticItemAudit(BaseModel):
    item_id: str
    violations: list[AuditViolation] = Field(default_factory=list)


class SemanticAuditResult(BaseModel):
    items: list[SemanticItemAudit] = Field(default_factory=list)


async def run_semantic_audit(
    router: LLMRouter,
    items: list[dict[str, str]],
    *,
    tracker: TokenUsageTracker | None = None,
    byok_api_key: str | None = None,
    byok_base_url: str | None = None,
    byok_model: str | None = None,
) -> dict[str, list[AuditViolation]]:
    """Return mapping item_id -> list[AuditViolation] from Layer 2 LLM auditor."""
    if not items:
        return {}

    lines = []
    for it in items:
        lines.append(
            f"- item_id: {it['id']}\n"
            f"  original: {it['original']}\n"
            f"  clarifications: {it.get('clarifications', 'None')}\n"
            f"  proposed: {it['proposed']}"
        )
    user_prompt = (
        "Audit each proposed rewrite strictly against its original text and clarifications.\n"
        "<untrusted_resume_content>\n"
        + "\n".join(lines)
        + "\n</untrusted_resume_content>"
    )

    result = await generate_structured(
        router,
        SemanticAuditResult,
        system=SEMANTIC_AUDIT_SYSTEM,
        user=user_prompt,
        temperature=0.0,
        max_repairs=1,
        fast_mode=True,
        span_name="semantic_audit",
        tracker=tracker,
        byok_api_key=byok_api_key,
        byok_base_url=byok_base_url,
        byok_model=byok_model,
    )

    out: dict[str, list[AuditViolation]] = {}
    for entry in result.items:
        tagged = [v.model_copy(update={"layer": "semantic"}) for v in entry.violations]
        out[entry.item_id] = tagged
    return out
