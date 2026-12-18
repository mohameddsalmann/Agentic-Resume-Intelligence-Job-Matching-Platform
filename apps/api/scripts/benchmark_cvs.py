"""Privacy-safe real-CV latency & quality benchmark harness.

Runs SHA-256 deduplicated PDFs from `test cv/` through the 3-tier ingestion router,
Quality Gate, Pydantic v2 extraction, and (for representative CVs) the full match/
clarify/tailor/audit pipeline. NEVER prints candidate PII (names, emails, phones).
"""

import asyncio
import hashlib
import json
import sys
import time
from pathlib import Path

from app.config import get_settings
from app.graph.nodes import make_nodes
from app.ingestion.router import HybridIngestionRouter
from app.llm.client import LLMRouter

TEST_CV_DIR = Path(r"E:\work\agentic reusme\test cv")

SAMPLE_JD = (
    "Senior AI Engineer — TechCorp\n"
    "We are looking for a Senior AI Engineer to build reliable, low-latency LLM applications.\n"
    "Requirements:\n"
    "- Strong Python and FastAPI backend API development\n"
    "- Production RAG pipelines with PostgreSQL / pgvector or vector databases\n"
    "- Agentic workflows using LangGraph or similar orchestration frameworks\n"
    "- Docker containerization and CI/CD pipelines (GitHub Actions)\n"
    "- Automated LLM evaluation, observability (Langfuse/LangSmith), and testing\n"
    "- Nice to have: Redis caching, WebSockets/SSE streaming, Arabic & English fluency\n"
)


def _dedupe_pdfs(directory: Path) -> list[tuple[str, bytes, str]]:
    seen: set[str] = set()
    unique: list[tuple[str, bytes, str]] = []
    for path in sorted(directory.glob("*.pdf")):
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()[:12]
        if digest in seen:
            print(f"SKIP DUPLICATE: {path.name} (sha256={digest})")
            continue
        seen.add(digest)
        unique.append((path.name, data, digest))
    return unique


async def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else "full"
    settings = get_settings()
    llm_router = LLMRouter(settings)
    ingest_router = HybridIngestionRouter(settings)
    nodes = make_nodes(settings, llm_router)

    files = _dedupe_pdfs(TEST_CV_DIR)
    print(f"\n=== Real-CV Benchmark ({len(files)} unique PDFs, mode={mode}) ===")
    print(
        f"Chain configured: groq={bool(settings.groq_api_key)} ({settings.groq_models}) | "
        f"google={bool(settings.google_api_key)} ({settings.google_models}) | "
        f"openrouter={bool(settings.openrouter_api_key)}"
    )

    summary_rows: list[dict[str, object]] = []
    for fname, data, digest in files:
        print(f"\n--- [{digest}] {fname} ({len(data) / 1024:.1f} KB) ---")
        t0 = time.perf_counter()
        parse_res = await ingest_router.ingest(data, fname)
        ingest_ms = int((time.perf_counter() - t0) * 1000)
        d = parse_res.diagnostics
        print(
            f"  INGEST : {ingest_ms}ms | tier={d.tier_used} | pages={d.page_count} | "
            f"chars={d.char_count} | links={d.hyperlink_count} | qgate={d.quality_passed} | "
            f"flags={d.flags} | fallback={d.fallback_triggered}"
        )

        row: dict[str, object] = {
            "file": fname,
            "kb": round(len(data) / 1024, 1),
            "tier": d.tier_used,
            "fallback": d.fallback_triggered,
            "flags": list(d.flags),
            "pages": d.page_count,
            "chars": d.char_count,
            "links": d.hyperlink_count,
            "ingest_ms": ingest_ms,
        }

        if mode in ("extract", "full"):
            state: dict[str, object] = {
                "source_filename": fname,
                "source_markdown": parse_res.markdown[: settings.max_cv_chars],
                "source_raw_text": parse_res.raw_text[: settings.max_cv_chars],
                "hyperlinks": [h.model_dump() for h in parse_res.hyperlinks],
                "parse_diagnostics": d.model_dump(),
                "jd_raw_text": SAMPLE_JD if mode == "full" and ("AI_Engineer" in fname or "Data_Engineer" in fname or "ATS Optimized" in fname) else "",
                "audit_retry_count": 0,
                "token_usage": {},
            }
            t1 = time.perf_counter()
            try:
                ext = await nodes["extract_profile"](state, {"configurable": {}})
                ext_ms = int((time.perf_counter() - t1) * 1000)
                prof = ext["profile"]
                tu = ext.get("token_usage") or {}
                print(
                    f"  EXTRACT: {ext_ms}ms | roles={len(prof.get('experience', []))} | "
                    f"skills={len(prof.get('skills', []))} | comp={ext.get('completeness_score')}% | "
                    f"jd_parallel={'jd_analysis' in ext} | providers={tu.get('providers_used')} | "
                    f"tokens={tu.get('prompt_tokens')}/{tu.get('completion_tokens')}"
                )
                row.update(
                    extract_ms=ext_ms,
                    roles=len(prof.get("experience", [])),
                    skills=len(prof.get("skills", [])),
                    completeness=ext.get("completeness_score"),
                    providers=tu.get("providers_used"),
                    prompt_tokens=tu.get("prompt_tokens"),
                    completion_tokens=tu.get("completion_tokens"),
                )
                state.update(ext)

                # Run full match + clarify + rewrite + audit on representative AI/Data/ATS CVs
                if state.get("jd_analysis"):
                    t2 = time.perf_counter()
                    await nodes["ingest_and_parse_jd"](state, {"configurable": {}})
                    m_res = await nodes["match_requirements"](state, {"configurable": {}})
                    state.update(m_res)
                    c_res = await nodes["plan_clarifications"](state, {"configurable": {}})
                    state.update(c_res)
                    g1_g2_ms = int((time.perf_counter() - t2) * 1000)
                    qs = state.get("clarifying_questions") or []
                    multi_cnt = sum(1 for q in qs if q.get("input_type") == "multi_select")
                    print(
                        f"  G1->G2 : {g1_g2_ms}ms | cov_before={m_res['coverage_before']['score']}% | "
                        f"qs={len(qs)} (multi_select={multi_cnt})"
                    )
                    # Skip clarifications safely and run tailor + 2-layer audit
                    for q in qs:
                        q["skipped"] = True
                        q["skip_reason"] = "omit"
                    state["clarifying_questions"] = qs
                    t3 = time.perf_counter()
                    rw = await nodes["rewrite_resume"](state, {"configurable": {}})
                    state.update(rw)
                    au = await nodes["audit_rewrites"](state, {"configurable": {}})
                    state.update(au)
                    if not au.get("audit_passed"):
                        rw2 = await nodes["rewrite_resume"](state, {"configurable": {}})
                        state.update(rw2)
                        au2 = await nodes["audit_rewrites"](state, {"configurable": {}})
                        state.update(au2)
                    cov_a = await nodes["recompute_coverage"](state)
                    tailor_ms = int((time.perf_counter() - t3) * 1000)
                    tc = state["tailored_cv"]
                    tu_final = state.get("token_usage") or {}
                    print(
                        f"  TAILOR : {tailor_ms}ms | cov_after={cov_a['coverage_after']['score']}% | "
                        f"reverted={tc['total_reverted']} | flagged={tc['total_flagged']} | "
                        f"total_calls={tu_final.get('calls')} | providers={tu_final.get('providers_used')}"
                    )
                    row.update(
                        g1_g2_ms=g1_g2_ms,
                        tailor_ms=tailor_ms,
                        total_e2e_ms=ingest_ms + ext_ms + g1_g2_ms + tailor_ms,
                        cov_before=m_res["coverage_before"]["score"],
                        cov_after=cov_a["coverage_after"]["score"],
                        reverted=tc["total_reverted"],
                        total_calls=tu_final.get("calls"),
                        multi_select_qs=multi_cnt,
                    )
            except Exception as exc:
                ext_ms = int((time.perf_counter() - t1) * 1000)
                print(f"  ERROR ({ext_ms}ms): {type(exc).__name__}: {str(exc)[:180]}")
                row["error"] = f"{type(exc).__name__}"

        summary_rows.append(row)

    out_path = Path(r"C:\Users\asus\.gemini\antigravity\brain\3cf7f9cc-fa59-40b3-8ba1-f2f73ba663ad\scratch\pw\benchmark_results.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(summary_rows, indent=2), encoding="utf-8")
    print(f"\nSaved aggregate benchmark (zero PII) to {out_path}")


if __name__ == "__main__":
    asyncio.run(main())
