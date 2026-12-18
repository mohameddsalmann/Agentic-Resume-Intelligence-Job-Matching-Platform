"""LangGraph workflow nodes with real HITL interrupt() gates and 2-layer audit loop."""

import asyncio
import json
import logging
from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt
from pydantic import BaseModel, Field

from app.config import Settings
from app.graph.state import CopilotState
from app.ingestion.jd_fetcher import fetch_job_description
from app.ingestion.router import HybridIngestionRouter
from app.llm.client import LLMRouter, TokenUsageTracker
from app.llm.observability import ObservationKind, node_span
from app.llm.prompts import (
    EXTRACT_PROFILE_SYSTEM,
    MATCH_REQUIREMENTS_SYSTEM,
    PARSE_JD_SYSTEM,
    PLAN_CLARIFICATIONS_SYSTEM,
    REWRITE_RESUME_SYSTEM,
)
from app.llm.structured import generate_structured
from app.schemas.matching import JDAnalysis, RequirementEvidence
from app.schemas.profile import CandidateProfile, compute_completeness
from app.schemas.tailoring import (
    BulletRewrite,
    ClarifyingQuestion,
    TailoredCV,
)
from app.verification.coverage import build_candidate_corpus, compute_coverage_report
from app.verification.deterministic_audit import EvidencePool, audit_rewrite_deterministic
from app.verification.semantic_audit import run_semantic_audit

logger = logging.getLogger(__name__)


class MatchBatchOutput(BaseModel):
    evidence: list[RequirementEvidence] = Field(default_factory=list)


class ClarificationsOutput(BaseModel):
    questions: list[ClarifyingQuestion] = Field(default_factory=list)


class RewriteDraftItem(BaseModel):
    id: str
    proposed: str
    rationale: str = ""
    source_cv_quote: str = ""
    clarification_ids: list[str] = Field(default_factory=list)
    matched_keywords: list[str] = Field(default_factory=list)


class RewriteBatchOutput(BaseModel):
    summary_proposed: str = ""
    summary_rationale: str = ""
    bullets: list[RewriteDraftItem] = Field(default_factory=list)
    reordered_skills: list[str] = Field(default_factory=list)


def _runtime_opts(config: RunnableConfig) -> dict[str, Any]:
    return dict(config.get("configurable", {}))


def _load_tracker(state: CopilotState) -> TokenUsageTracker:
    existing = state.get("token_usage") or {}
    return TokenUsageTracker(
        calls=int(existing.get("calls", 0)),
        prompt_tokens=int(existing.get("prompt_tokens", 0)),
        completion_tokens=int(existing.get("completion_tokens", 0)),
        total_latency_ms=int(existing.get("total_latency_ms", 0)),
        providers_used=list(existing.get("providers_used", [])),
    )


def make_nodes(settings: Settings, llm_router: LLMRouter) -> dict[str, Any]:
    ingestion_router = HybridIngestionRouter(settings)

    async def ingest_resume(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        # 0ms reuse path: saved Master Profile pre-loaded from Postgres
        if state.get("profile") and state.get("source_markdown"):
            return {"status": "ingesting"}

        opts = _runtime_opts(config)
        file_bytes: bytes | None = opts.get("file_bytes")
        filename: str = state.get("source_filename") or "resume.pdf"
        if file_bytes is None:
            return {"status": "ingesting"}

        result = await ingestion_router.ingest(
            file_bytes,
            filename,
            deep_vision_requested=bool(state.get("deep_vision_requested")),
            byok_api_key=opts.get("byok_api_key"),
            byok_base_url=opts.get("byok_base_url"),
            store_pngs=opts.get("store_pngs"),
        )
        return {
            "source_markdown": result.markdown[: settings.max_cv_chars],
            "source_raw_text": result.raw_text[: settings.max_cv_chars],
            "hyperlinks": [h.model_dump() for h in result.hyperlinks],
            "parse_diagnostics": result.diagnostics.model_dump(),
            "page_image_uris": result.page_image_uris,
            "status": "ingesting",
        }

    async def extract_profile(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        opts = _runtime_opts(config)
        tracker = _load_tracker(state)

        # Skip LLM extraction when reusing a saved verified Master Profile (0ms)
        if state.get("profile") and not opts.get("file_bytes"):
            existing_profile = CandidateProfile.model_validate(state["profile"])
            jd_raw_reuse = (state.get("jd_raw_text") or "").strip()
            out_reuse: dict[str, Any] = {
                "completeness_score": compute_completeness(existing_profile),
                "status": "awaiting_profile_review",
            }
            if len(jd_raw_reuse) >= 40 and not state.get("jd_analysis"):
                jd_res = await generate_structured(
                    llm_router,
                    JDAnalysis,
                    system=PARSE_JD_SYSTEM,
                    user=(
                        "<untrusted_job_description>\n"
                        f"{jd_raw_reuse[: settings.max_jd_chars]}\n"
                        "</untrusted_job_description>\n\n"
                        "Extract structured requirements from this job description."
                    ),
                    temperature=0.0,
                    max_repairs=settings.llm_max_repair_attempts,
                    fast_mode=True,
                    span_name="parse_jd_parallel",
                    tracker=tracker,
                    byok_api_key=opts.get("byok_api_key"),
                    byok_base_url=opts.get("byok_base_url"),
                    byok_model=opts.get("byok_model"),
                )
                out_reuse["jd_analysis"] = jd_res.model_dump()
                out_reuse["target_role"] = state.get("target_role") or jd_res.role_title
                out_reuse["company_name"] = state.get("company_name") or jd_res.company_name
                out_reuse["token_usage"] = tracker.to_dict()
            return out_reuse

        links_text = "\n".join(
            f"- {h.get('anchor_text', '')}: {h.get('url', '')}"
            for h in (state.get("hyperlinks") or [])
        ) or "None"

        user_prompt = (
            "<embedded_hyperlinks>\n"
            f"{links_text}\n"
            "</embedded_hyperlinks>\n\n"
            "<untrusted_resume_content>\n"
            f"{state.get('source_markdown', '')}\n"
            "</untrusted_resume_content>\n\n"
            "Extract the structured CandidateProfile faithfully."
        )

        profile_coro = generate_structured(
            llm_router,
            CandidateProfile,
            system=EXTRACT_PROFILE_SYSTEM,
            user=user_prompt,
            temperature=0.0,
            max_repairs=settings.llm_max_repair_attempts,
            fast_mode=True,
            span_name="extract_profile",
            tracker=tracker,
            byok_api_key=opts.get("byok_api_key"),
            byok_base_url=opts.get("byok_base_url"),
            byok_model=opts.get("byok_model"),
        )

        # Parallel optimization: if user pasted JD upfront, parse it concurrently with CV extraction!
        jd_raw = (state.get("jd_raw_text") or "").strip()
        if len(jd_raw) >= 40:
            jd_coro = generate_structured(
                llm_router,
                JDAnalysis,
                system=PARSE_JD_SYSTEM,
                user=(
                    "<untrusted_job_description>\n"
                    f"{jd_raw[: settings.max_jd_chars]}\n"
                    "</untrusted_job_description>\n\n"
                    "Extract structured requirements from this job description."
                ),
                temperature=0.0,
                max_repairs=settings.llm_max_repair_attempts,
                fast_mode=True,
                span_name="parse_jd_parallel",
                tracker=tracker,
                byok_api_key=opts.get("byok_api_key"),
                byok_base_url=opts.get("byok_base_url"),
                byok_model=opts.get("byok_model"),
            )
            profile, jd_parallel = await asyncio.gather(profile_coro, jd_coro)
        else:
            profile = await profile_coro
            jd_parallel = None

        # Ensure hyperlinks extracted at Tier 1 are not silently dropped
        for h in state.get("hyperlinks") or []:
            url = str(h.get("url", ""))
            lower = url.lower()
            if "linkedin.com" in lower and not profile.contact.linkedin:
                profile.contact.linkedin = url
                profile.contact.status["linkedin"] = "source_confirmed"
            elif "github.com" in lower and not profile.contact.github:
                profile.contact.github = url
                profile.contact.status["github"] = "source_confirmed"

        result_update: dict[str, Any] = {
            "profile": profile.model_dump(),
            "completeness_score": compute_completeness(profile),
            "token_usage": tracker.to_dict(),
            "status": "awaiting_profile_review",
        }
        if jd_parallel is not None:
            result_update["jd_analysis"] = jd_parallel.model_dump()
            result_update["target_role"] = state.get("target_role") or jd_parallel.role_title
            result_update["company_name"] = state.get("company_name") or jd_parallel.company_name
        return result_update

    async def review_profile_interrupt(state: CopilotState) -> dict[str, Any]:
        """HITL Interrupt 1: pause graph until user verifies/edits Master Profile & supplies JD."""
        resume_payload = interrupt(
            {
                "type": "review_profile",
                "profile": state.get("profile", {}),
                "completeness_score": state.get("completeness_score", 0),
                "parse_diagnostics": state.get("parse_diagnostics", {}),
                "hyperlinks": state.get("hyperlinks", []),
            }
        )
        edited_profile = CandidateProfile.model_validate(resume_payload["profile"])
        new_jd_text = str(resume_payload.get("jd_raw_text", state.get("jd_raw_text", "")))[: settings.max_jd_chars]
        jd_changed = new_jd_text.strip() != (state.get("jd_raw_text") or "").strip()
        out_review: dict[str, Any] = {
            "profile": edited_profile.model_dump(),
            "completeness_score": compute_completeness(edited_profile),
            "jd_raw_text": new_jd_text,
            "jd_source_url": str(resume_payload.get("jd_source_url", state.get("jd_source_url", ""))),
            "target_role": str(resume_payload.get("target_role", state.get("target_role", ""))),
            "company_name": str(resume_payload.get("company_name", state.get("company_name", ""))),
            "status": "matching",
        }
        if jd_changed:
            out_review["jd_analysis"] = {}
        return out_review

    async def ingest_and_parse_jd(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        opts = _runtime_opts(config)
        tracker = _load_tracker(state)
        jd_text = (state.get("jd_raw_text") or "").strip()
        jd_url = (state.get("jd_source_url") or "").strip()

        if len(jd_text) < 40 and jd_url:
            jd_text, _method = await fetch_job_description(jd_url, settings)

        if len(jd_text) < 40:
            raise ValueError("Job description text is too short. Please paste the full job description.")

        # Reuse pre-parsed jd_analysis when parsed in parallel during ingest (saves 1 LLM round-trip!)
        existing_jd = state.get("jd_analysis")
        if existing_jd and isinstance(existing_jd, dict) and existing_jd.get("requirements"):
            return {"jd_raw_text": jd_text[: settings.max_jd_chars]}

        user_prompt = (
            "<untrusted_job_description>\n"
            f"{jd_text[: settings.max_jd_chars]}\n"
            "</untrusted_job_description>\n\n"
            "Extract structured requirements from this job description."
        )
        jd_analysis = await generate_structured(
            llm_router,
            JDAnalysis,
            system=PARSE_JD_SYSTEM,
            user=user_prompt,
            temperature=0.0,
            max_repairs=settings.llm_max_repair_attempts,
            fast_mode=True,
            span_name="parse_jd",
            tracker=tracker,
            byok_api_key=opts.get("byok_api_key"),
            byok_base_url=opts.get("byok_base_url"),
            byok_model=opts.get("byok_model"),
        )
        return {
            "jd_raw_text": jd_text[: settings.max_jd_chars],
            "jd_analysis": jd_analysis.model_dump(),
            "target_role": state.get("target_role") or jd_analysis.role_title,
            "company_name": state.get("company_name") or jd_analysis.company_name,
            "token_usage": tracker.to_dict(),
        }

    async def match_requirements(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        opts = _runtime_opts(config)
        tracker = _load_tracker(state)
        profile = CandidateProfile.model_validate(state["profile"])
        jd = JDAnalysis.model_validate(state["jd_analysis"])

        # Compact non-duplicated prompt (~40% fewer tokens than indent=2 + duplicate raw CV)
        compact_evidence = {
            "summary": profile.summary,
            "skills": profile.skills,
            "years_experience": profile.years_experience,
            "languages": profile.languages,
            "certifications": profile.certifications,
            "education": [
                {"degree": e.degree, "field": e.field, "institution": e.institution, "end": e.end_date}
                for e in profile.education
            ],
            "experience": [
                {
                    "role": f"{ex.title} @ {ex.company}",
                    "dates": f"{ex.start_date}-{ex.end_date}",
                    "bullets": [b.text for b in ex.bullets],
                }
                for ex in profile.experience
            ],
            "projects": [
                {"name": p.name, "tech": p.technologies, "bullets": [b.text for b in p.bullets]}
                for p in profile.projects
            ],
        }
        user_prompt = (
            "<jd_requirements>\n"
            f"{jd.model_dump_json()}\n"
            "</jd_requirements>\n\n"
            "<untrusted_resume_content>\n"
            f"{json.dumps(compact_evidence, ensure_ascii=False, separators=(',', ':'))}\n"
            "</untrusted_resume_content>"
        )

        batch = await generate_structured(
            llm_router,
            MatchBatchOutput,
            system=MATCH_REQUIREMENTS_SYSTEM,
            user=user_prompt,
            temperature=0.0,
            max_repairs=settings.llm_max_repair_attempts,
            fast_mode=True,
            span_name="match_requirements",
            tracker=tracker,
            byok_api_key=opts.get("byok_api_key"),
            byok_base_url=opts.get("byok_base_url"),
            byok_model=opts.get("byok_model"),
        )

        corpus = build_candidate_corpus(state.get("source_markdown", ""), profile)
        coverage = compute_coverage_report(jd, batch.evidence, corpus)
        return {
            "coverage_before": coverage.model_dump(),
            "token_usage": tracker.to_dict(),
        }

    async def plan_clarifications(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        opts = _runtime_opts(config)
        tracker = _load_tracker(state)
        coverage = state.get("coverage_before") or {}
        gaps = [
            ev for ev in coverage.get("evidence", [])
            if ev.get("status") in ("missing", "partial")
        ]
        if not gaps:
            return {"clarifying_questions": [], "status": "awaiting_clarification"}

        compact_gaps = json.dumps(gaps[:8], ensure_ascii=False, separators=(",", ":"))
        compact_skills = json.dumps(
            {
                "skills": (state.get("profile") or {}).get("skills", []),
                "roles": [
                    f"{ex.get('title','')} @ {ex.get('company','')} ({ex.get('start_date','')}-{ex.get('end_date','')})"
                    for ex in (state.get("profile") or {}).get("experience", [])
                ],
                "bullets": [
                    b.get("text", "")
                    for ex in (state.get("profile") or {}).get("experience", [])
                    for b in ex.get("bullets", [])
                ][:12],
            },
            ensure_ascii=False,
            separators=(",", ":"),
        )
        user_prompt = (
            "<gaps_to_clarify>\n"
            f"{compact_gaps}\n"
            "</gaps_to_clarify>\n\n"
            "<untrusted_resume_content>\n"
            f"{compact_skills}\n"
            "</untrusted_resume_content>\n\n"
            "Generate up to 4 sharp clarifying questions for the highest-impact gaps."
        )
        out = await generate_structured(
            llm_router,
            ClarificationsOutput,
            system=PLAN_CLARIFICATIONS_SYSTEM,
            user=user_prompt,
            temperature=0.1,
            max_repairs=1,
            fast_mode=True,
            span_name="plan_clarifications",
            tracker=tracker,
            byok_api_key=opts.get("byok_api_key"),
            byok_base_url=opts.get("byok_base_url"),
            byok_model=opts.get("byok_model"),
        )
        return {
            "clarifying_questions": [q.model_dump() for q in out.questions[:4]],
            "token_usage": tracker.to_dict(),
            "status": "awaiting_clarification",
        }

    async def clarify_gaps_interrupt(state: CopilotState) -> dict[str, Any]:
        """HITL Interrupt 2: pause until user answers or skips anti-fabrication clarifying Q&A."""
        questions = [ClarifyingQuestion.model_validate(q) for q in state.get("clarifying_questions", [])]
        if not questions:
            return {"status": "rewriting"}

        resume_payload = interrupt(
            {
                "type": "clarify_gaps",
                "coverage_before": state.get("coverage_before", {}),
                "questions": [q.model_dump() for q in questions],
            }
        )
        answers_by_id = {
            str(a.get("question_id")): a
            for a in (resume_payload.get("answers") or [])
        }
        updated: list[dict[str, Any]] = []
        for q in questions:
            ans = answers_by_id.get(q.id, {})
            skipped = bool(ans.get("skipped", False))
            updated.append(
                q.model_copy(
                    update={
                        "answer": str(ans.get("answer", "")).strip(),
                        "skipped": skipped,
                        "skip_reason": str(ans.get("skip_reason", "omit" if skipped else "none")),
                    }
                ).model_dump()
            )
        return {
            "clarifying_questions": updated,
            "status": "rewriting",
        }

    async def rewrite_resume(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        opts = _runtime_opts(config)
        tracker = _load_tracker(state)
        profile = CandidateProfile.model_validate(state["profile"])
        jd = JDAnalysis.model_validate(state["jd_analysis"])
        questions = [
            ClarifyingQuestion.model_validate(q)
            for q in state.get("clarifying_questions", [])
            if q.get("answer") and not q.get("skipped")
        ]
        retry_count = int(state.get("audit_retry_count", 0))
        feedback = state.get("audit_feedback") or []

        # Collect source bullets for rewriting
        source_items: list[dict[str, str]] = []
        for exp in profile.experience:
            for b in exp.bullets:
                source_items.append({
                    "id": b.id,
                    "section": "experience",
                    "parent_id": exp.id,
                    "parent_label": f"{exp.title} — {exp.company}",
                    "original": b.text,
                })
        for proj in profile.projects:
            for b in proj.bullets:
                source_items.append({
                    "id": b.id,
                    "section": "project",
                    "parent_id": proj.id,
                    "parent_label": proj.name,
                    "original": b.text,
                })

        clarif_block = "\n".join(
            f"- [{q.id}] Q: {q.question} | User Answer: {q.answer}" for q in questions
        ) or "None provided."
        feedback_block = (
            "\n\nANTI-FABRICATION AUDIT FEEDBACK (FIX THESE VIOLATIONS STRICTLY):\n"
            + "\n".join(f"- {f}" for f in feedback)
            if feedback
            else ""
        )

        user_prompt = (
            "<untrusted_job_description>\n"
            f"{jd.model_dump_json()}\n"
            "</untrusted_job_description>\n\n"
            "<user_clarifications>\n"
            f"{clarif_block}\n"
            "</user_clarifications>\n\n"
            "<untrusted_resume_content>\n"
            f"ORIGINAL SUMMARY: {profile.summary}\n"
            f"VERIFIED SKILLS: {json.dumps(profile.skills, ensure_ascii=False)}\n"
            f"BULLETS TO TAILOR:\n{json.dumps(source_items, ensure_ascii=False, separators=(',', ':'))}\n"
            "</untrusted_resume_content>"
            f"{feedback_block}"
        )

        draft = await generate_structured(
            llm_router,
            RewriteBatchOutput,
            system=REWRITE_RESUME_SYSTEM,
            user=user_prompt,
            temperature=0.15 if retry_count == 0 else 0.0,
            max_repairs=settings.llm_max_repair_attempts,
            fast_mode=True,
            span_name="rewrite_resume",
            tracker=tracker,
            byok_api_key=opts.get("byok_api_key"),
            byok_base_url=opts.get("byok_base_url"),
            byok_model=opts.get("byok_model"),
        )

        draft_by_id = {d.id: d for d in draft.bullets}
        rewrites: list[BulletRewrite] = []
        for item in source_items:
            d = draft_by_id.get(item["id"])
            proposed = d.proposed.strip() if d and d.proposed.strip() else item["original"]
            rewrites.append(
                BulletRewrite(
                    id=item["id"],
                    section=item["section"],  # type: ignore[arg-type]
                    parent_id=item["parent_id"],
                    parent_label=item["parent_label"],
                    original=item["original"],
                    proposed=proposed,
                    rationale=d.rationale if d else "",
                    source_cv_quote=(d.source_cv_quote if d else "") or item["original"],
                    clarification_ids=d.clarification_ids if d else [],
                    matched_keywords=d.matched_keywords if d else [],
                    retry_count=retry_count,
                )
            )

        # Keep ONLY verified skills (never allow LLM to sneak JD skills into reordered_skills)
        verified_lower = {s.lower(): s for s in profile.skills}
        reordered: list[str] = []
        for s in draft.reordered_skills:
            canon = verified_lower.get(s.strip().lower())
            if canon and canon not in reordered:
                reordered.append(canon)
        for s in profile.skills:
            if s not in reordered:
                reordered.append(s)

        tailored = TailoredCV(
            summary_original=profile.summary,
            summary_proposed=draft.summary_proposed.strip() or profile.summary,
            summary_rationale=draft.summary_rationale,
            bullet_rewrites=rewrites,
            reordered_skills=reordered,
            profile=profile,
        )
        return {
            "tailored_cv": tailored.model_dump(),
            "token_usage": tracker.to_dict(),
        }

    async def audit_rewrites(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
        """2-Layer Anti-Fabrication Gate: deterministic token audit + semantic LLM audit."""
        opts = _runtime_opts(config)
        tracker = _load_tracker(state)
        profile = CandidateProfile.model_validate(state["profile"])
        tailored = TailoredCV.model_validate(state["tailored_cv"])
        questions = [
            ClarifyingQuestion.model_validate(q)
            for q in state.get("clarifying_questions", [])
            if q.get("answer") and not q.get("skipped")
        ]
        answers_by_id = {q.id: q.answer for q in questions}
        all_answers = list(answers_by_id.values())

        pool = EvidencePool.from_sources(
            source_markdown=state.get("source_markdown", ""),
            profile=profile,
            clarification_answers=all_answers,
        )

        retry_count = int(state.get("audit_retry_count", 0))
        feedback: list[dict[str, Any]] = []
        any_failed = False

        # Layer 1: deterministic verification for summary & every bullet
        sum_viols = audit_rewrite_deterministic(
            original=tailored.summary_original,
            proposed=tailored.summary_proposed,
            pool=pool,
            local_clarifications=all_answers,
        )
        bullet_viols: dict[str, list[Any]] = {}
        sem_candidates: list[dict[str, str]] = [
            {
                "id": "__summary__",
                "original": tailored.summary_original,
                "proposed": tailored.summary_proposed,
                "clarifications": " | ".join(all_answers),
            }
        ]
        for b in tailored.bullet_rewrites:
            linked = [answers_by_id[cid] for cid in b.clarification_ids if cid in answers_by_id]
            viols = audit_rewrite_deterministic(
                original=b.original,
                proposed=b.proposed,
                pool=pool,
                local_clarifications=linked,
            )
            bullet_viols[b.id] = viols
            if b.proposed != b.original:
                sem_candidates.append({
                    "id": b.id,
                    "original": b.original,
                    "proposed": b.proposed,
                    "clarifications": " | ".join(linked),
                })

        # Layer 2: semantic inflation auditor (best-effort if free model available)
        sem_map: dict[str, list[Any]] = {}
        try:
            sem_map = await run_semantic_audit(
                llm_router,
                sem_candidates,
                tracker=tracker,
                byok_api_key=opts.get("byok_api_key"),
                byok_base_url=opts.get("byok_base_url"),
                byok_model=opts.get("byok_model"),
            )
        except Exception as exc:
            logger.warning("Layer 2 semantic audit skipped due to provider error: %s", exc)

        # Combine violations + apply retry or safe revert
        combined_sum = list(sum_viols) + list(sem_map.get("__summary__", []))
        tailored.summary_violations = combined_sum
        tailored.summary_audit_passed = len(combined_sum) == 0
        if combined_sum:
            any_failed = True
            if retry_count >= 1:
                tailored.summary_proposed = tailored.summary_original
                tailored.summary_rationale = "Reverted to original summary to prevent unverified claims."
            else:
                feedback.append({
                    "id": "__summary__",
                    "violations": [v.model_dump() for v in combined_sum],
                })

        reverted_count = 0
        flagged_count = 0
        updated_bullets: list[BulletRewrite] = []
        for b in tailored.bullet_rewrites:
            combined = list(bullet_viols.get(b.id, [])) + list(sem_map.get(b.id, []))
            if combined:
                any_failed = True
                flagged_count += 1
                if retry_count >= 1:
                    # Safe revert to original bullet!
                    reverted_count += 1
                    updated_bullets.append(
                        b.model_copy(
                            update={
                                "proposed": b.original,
                                "audit_passed": False,
                                "reverted_to_original": True,
                                "violations": combined,
                                "rationale": "Reverted automatically: could not verify all claims against your CV.",
                            }
                        )
                    )
                else:
                    feedback.append({"id": b.id, "violations": [v.model_dump() for v in combined]})
                    updated_bullets.append(
                        b.model_copy(update={"audit_passed": False, "violations": combined})
                    )
            else:
                updated_bullets.append(b.model_copy(update={"audit_passed": True, "violations": []}))

        tailored.bullet_rewrites = updated_bullets
        tailored.total_reverted = reverted_count
        tailored.total_flagged = flagged_count

        return {
            "tailored_cv": tailored.model_dump(),
            "audit_feedback": feedback,
            "audit_retry_count": retry_count + 1,
            "audit_passed": (not any_failed) or retry_count >= 1,
            "token_usage": tracker.to_dict(),
        }

    async def recompute_coverage(state: CopilotState) -> dict[str, Any]:
        """Recompute deterministic After Coverage score using verified tailored CV + user answers."""
        profile = CandidateProfile.model_validate(state["profile"])
        jd = JDAnalysis.model_validate(state["jd_analysis"])
        tailored = TailoredCV.model_validate(state["tailored_cv"])
        before_raw = state.get("coverage_before") or {}
        before_ev = [RequirementEvidence.model_validate(e) for e in before_raw.get("evidence", [])]
        answers = [
            q["answer"]
            for q in state.get("clarifying_questions", [])
            if q.get("answer") and not q.get("skipped")
        ]

        tailored_text = "\n".join(
            [tailored.summary_proposed, " ".join(tailored.reordered_skills)]
            + [b.proposed for b in tailored.bullet_rewrites]
        )
        corpus = build_candidate_corpus(tailored_text, profile, clarifications=answers)

        # Promote any previously missing requirement if a user clarification genuinely supplies evidence
        updated_ev: list[RequirementEvidence] = []
        for ev in before_ev:
            if ev.status == "missing" and answers:
                label_lower = ev.label.lower()
                hit = next((a for a in answers if label_lower in a.lower()), "")
                if hit:
                    updated_ev.append(
                        ev.model_copy(
                            update={"status": "matched", "verbatim_quote": hit, "quote_verified": True}
                        )
                    )
                    continue
            updated_ev.append(ev)

        after_report = compute_coverage_report(jd, updated_ev, corpus)
        return {
            "coverage_after": after_report.model_dump(),
            "status": "completed",
        }

    def _wrap_node(
        fn: Any,
        *,
        obs_name: str,
        as_type: ObservationKind,
        in_summary: Any,
        out_summary: Any,
        takes_config: bool = True,
    ) -> Any:
        if takes_config:

            async def _wrapped(state: CopilotState, config: RunnableConfig) -> dict[str, Any]:
                with node_span(
                    settings,
                    name=obs_name,
                    as_type=as_type,
                    input_summary=in_summary(state),
                ) as span:
                    res = await fn(state, config)
                    span.update(output=out_summary(res))
                    return dict(res)

            return _wrapped

        async def _wrapped_state(state: CopilotState) -> dict[str, Any]:
            with node_span(
                settings,
                name=obs_name,
                as_type=as_type,
                input_summary=in_summary(state),
            ) as span:
                res = await fn(state)
                span.update(output=out_summary(res))
                return dict(res)

        return _wrapped_state

    return {
        "ingest_resume": _wrap_node(
            ingest_resume,
            obs_name="ingest-resume",
            as_type="tool",
            in_summary=lambda s: {
                "filename_ext": (s.get("source_filename") or "").rsplit(".", 1)[-1].lower(),
                "deep_vision_requested": bool(s.get("deep_vision_requested")),
                "reused_master": bool(s.get("profile") and s.get("source_markdown")),
            },
            out_summary=lambda r: {
                "tier_used": (r.get("parse_diagnostics") or {}).get("tier_used"),
                "page_count": (r.get("parse_diagnostics") or {}).get("page_count"),
                "quality_passed": (r.get("parse_diagnostics") or {}).get("quality_passed"),
                "hyperlinks_count": len(r.get("hyperlinks") or []),
            },
        ),
        "extract_profile": _wrap_node(
            extract_profile,
            obs_name="extract-profile",
            as_type="chain",
            in_summary=lambda s: {
                "source_chars": len(s.get("source_markdown") or ""),
                "hyperlinks_count": len(s.get("hyperlinks") or []),
                "has_upfront_jd": len((s.get("jd_raw_text") or "").strip()) >= 40,
            },
            out_summary=lambda r: {
                "completeness_score": r.get("completeness_score"),
                "roles_extracted": len((r.get("profile") or {}).get("experience") or []),
                "skills_extracted": len((r.get("profile") or {}).get("skills") or []),
                "jd_parsed_in_parallel": bool(r.get("jd_analysis")),
            },
        ),
        "review_profile_interrupt": review_profile_interrupt,
        "ingest_and_parse_jd": _wrap_node(
            ingest_and_parse_jd,
            obs_name="ingest-and-parse-jd",
            as_type="chain",
            in_summary=lambda s: {
                "has_jd_url": bool(s.get("jd_source_url")),
                "jd_chars": len(s.get("jd_raw_text") or ""),
                "target_role": s.get("target_role") or "",
                "company_name": s.get("company_name") or "",
            },
            out_summary=lambda r: {
                "target_role": r.get("target_role") or "",
                "company_name": r.get("company_name") or "",
                "requirements_count": len((r.get("jd_analysis") or {}).get("requirements") or []),
            },
        ),
        "match_requirements": _wrap_node(
            match_requirements,
            obs_name="match-requirements",
            as_type="evaluator",
            in_summary=lambda s: {
                "requirements_count": len((s.get("jd_analysis") or {}).get("requirements") or []),
                "roles_count": len((s.get("profile") or {}).get("experience") or []),
            },
            out_summary=lambda r: {
                "coverage_before": (r.get("coverage_before") or {}).get("score"),
                "must_have_matched": (r.get("coverage_before") or {}).get("must_have_matched"),
                "must_have_total": (r.get("coverage_before") or {}).get("must_have_total"),
                "unverified_quotes_rejected": (r.get("coverage_before") or {}).get("unverified_quotes_rejected"),
            },
        ),
        "plan_clarifications": _wrap_node(
            plan_clarifications,
            obs_name="plan-clarifications",
            as_type="chain",
            in_summary=lambda s: {
                "coverage_before": (s.get("coverage_before") or {}).get("score"),
            },
            out_summary=lambda r: {
                "questions_count": len(r.get("clarifying_questions") or []),
            },
        ),
        "clarify_gaps_interrupt": clarify_gaps_interrupt,
        "rewrite_resume": _wrap_node(
            rewrite_resume,
            obs_name="rewrite-resume",
            as_type="chain",
            in_summary=lambda s: {
                "audit_retry_count": int(s.get("audit_retry_count") or 0),
                "clarifications_answered": sum(
                    1
                    for q in (s.get("clarifying_questions") or [])
                    if isinstance(q, dict) and q.get("answer") and not q.get("skipped")
                ),
            },
            out_summary=lambda r: {
                "bullets_rewritten": len((r.get("tailored_cv") or {}).get("bullet_rewrites") or []),
                "skills_reordered": len((r.get("tailored_cv") or {}).get("reordered_skills") or []),
            },
        ),
        "audit_rewrites": _wrap_node(
            audit_rewrites,
            obs_name="audit-rewrites",
            as_type="guardrail",
            in_summary=lambda s: {
                "audit_retry_count": int(s.get("audit_retry_count") or 0),
                "bullets_to_audit": len((s.get("tailored_cv") or {}).get("bullet_rewrites") or []),
            },
            out_summary=lambda r: {
                "audit_passed": bool(r.get("audit_passed")),
                "audit_retry_count": int(r.get("audit_retry_count") or 0),
                "reverted_count": sum(
                    1
                    for b in ((r.get("tailored_cv") or {}).get("bullet_rewrites") or [])
                    if isinstance(b, dict) and b.get("reverted_to_original")
                ),
            },
        ),
        "recompute_coverage": _wrap_node(
            recompute_coverage,
            obs_name="recompute-coverage",
            as_type="evaluator",
            in_summary=lambda s: {
                "coverage_before": (s.get("coverage_before") or {}).get("score"),
            },
            out_summary=lambda r: {
                "coverage_after": (r.get("coverage_after") or {}).get("score"),
                "status": r.get("status"),
            },
            takes_config=False,
        ),
    }
