"""Integration test for the full LangGraph HITL workflow (2 interrupts + retry/safe revert)."""

import pymupdf
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

from app.config import Settings
from app.graph.builder import build_copilot_graph
from app.llm.client import LLMRouter


class FakeLLMRouter(LLMRouter):
    """Deterministic fake LLM returning fabricated bullet first, then faithful rewrite."""

    def __init__(self, settings: Settings, fabricate_always: bool = False):
        super().__init__(settings)
        self.fabricate_always = fabricate_always
        self.rewrite_calls = 0

    async def complete_json(self, *, system: str, user: str, temperature: float = 0.1, **kwargs):
        compact_sys = system.replace(": ", ":")
        if '"title":"CandidateProfile"' in compact_sys:
            return (
                '{"contact":{"full_name":"Nadia Hassan","email":"nadia@example.com"},'
                '"summary":"Backend engineer with 3 years of Python and FastAPI experience.",'
                '"skills":["Python","FastAPI","PostgreSQL"],'
                '"experience":[{"id":"exp-1","company":"Acme","title":"Backend Engineer",'
                '"start_date":"2022","end_date":"Present",'
                '"bullets":[{"id":"bul-1","text":"Built FastAPI APIs serving 5k daily requests.",'
                '"source_span":{"page":1,"line":2,"quote":"Built FastAPI APIs serving 5k daily requests."}}]}],'
                '"projects":[],"education":[],"certifications":[],"languages":[],"missing_fields":["linkedin"]}',
                "fake",
            )
        if '"title":"JDAnalysis"' in compact_sys:
            return (
                '{"role_title":"Backend Engineer","company_name":"BetaCo","seniority":"Mid",'
                '"requirements":[{"id":"req-1","label":"FastAPI","category":"skill","priority":"must_have"},'
                '{"id":"req-2","label":"Redis","category":"skill","priority":"nice_to_have"}]}',
                "fake",
            )
        if '"title":"MatchBatchOutput"' in compact_sys:
            return (
                '{"evidence":[{"requirement_id":"req-1","label":"FastAPI","priority":"must_have",'
                '"status":"matched","verbatim_quote":"Built FastAPI APIs serving 5k daily requests."},'
                '{"requirement_id":"req-2","label":"Redis","priority":"nice_to_have",'
                '"status":"missing","verbatim_quote":""}]}',
                "fake",
            )
        if '"title":"ClarificationsOutput"' in compact_sys:
            return (
                '{"questions":[{"id":"q-1","requirement_id":"req-2","question":"Have you used Redis?",'
                '"reason":"Listed as nice-to-have in JD.","input_type":"single_select",'
                '"options":["Yes in production","Yes in side project","No"]}]}',
                "fake",
            )
        if '"title":"RewriteBatchOutput"' in compact_sys:
            self.rewrite_calls += 1
            if self.rewrite_calls == 1 or self.fabricate_always:
                # Deliberate fabrication: invented 92% metric + Kubernetes
                return (
                    '{"summary_proposed":"Backend engineer with 3 years of Python and FastAPI experience.",'
                    '"bullets":[{"id":"bul-1","proposed":"Cut latency by 92% using Kubernetes and FastAPI for 5k daily requests.",'
                    '"rationale":"Improved wording","source_cv_quote":"Built FastAPI APIs serving 5k daily requests."}],'
                    '"reordered_skills":["FastAPI","Kubernetes","Python","PostgreSQL"]}',
                    "fake",
                )
            return (
                '{"summary_proposed":"Backend engineer specializing in Python and FastAPI APIs.",'
                '"bullets":[{"id":"bul-1","proposed":"Engineered FastAPI APIs serving 5k daily requests.",'
                '"rationale":"Sharper verb","source_cv_quote":"Built FastAPI APIs serving 5k daily requests."}],'
                '"reordered_skills":["FastAPI","Python","PostgreSQL"]}',
                "fake",
            )
        if '"title":"SemanticAuditResult"' in compact_sys:
            return '{"items":[]}', "fake"
        raise AssertionError(f"Unexpected prompt: {system[:80]}")


def _make_pdf() -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "Nadia Hassan\nBackend Engineer\nnadia@example.com\n"
        "Built FastAPI APIs serving 5k daily requests.\n"
        + ("Python FastAPI PostgreSQL backend engineering experience. " * 10),
    )
    data = doc.tobytes()
    doc.close()
    return data


async def test_graph_hitl_interrupts_and_audit_retry():
    settings = Settings(app_env="development")
    router = FakeLLMRouter(settings, fabricate_always=False)
    graph = build_copilot_graph(MemorySaver(), settings, llm_router=router)
    cfg = {"configurable": {"thread_id": "test-thread-1", "file_bytes": _make_pdf()}}

    # Step 1: Runs to Interrupt 1 (review_profile)
    await graph.ainvoke(
        {"session_id": "s1", "user_id": "u1", "source_filename": "nadia.pdf", "audit_retry_count": 0},
        config=cfg,
    )
    snap1 = await graph.aget_state({"configurable": {"thread_id": "test-thread-1"}})
    intr1 = snap1.tasks[0].interrupts[0].value
    assert intr1["type"] == "review_profile"
    assert intr1["profile"]["contact"]["full_name"] == "Nadia Hassan"

    # Step 2: Resume Interrupt 1 with edited profile & JD -> stops at Interrupt 2
    await graph.ainvoke(
        Command(
            resume={
                "profile": intr1["profile"],
                "jd_raw_text": "We need a Mid Backend Engineer experienced in FastAPI and Redis caching pipelines.",
                "target_role": "Backend Engineer",
                "company_name": "BetaCo",
            }
        ),
        config={"configurable": {"thread_id": "test-thread-1"}},
    )
    snap2 = await graph.aget_state({"configurable": {"thread_id": "test-thread-1"}})
    intr2 = snap2.tasks[0].interrupts[0].value
    assert intr2["type"] == "clarify_gaps"
    assert intr2["coverage_before"]["score"] == 75

    # Step 3: Resume Interrupt 2 -> rewrites, catches fabrication, retries cleanly, completes
    await graph.ainvoke(
        Command(resume={"answers": [{"question_id": "q-1", "answer": "", "skipped": True}]}),
        config={"configurable": {"thread_id": "test-thread-1"}},
    )
    final_snap = await graph.aget_state({"configurable": {"thread_id": "test-thread-1"}})
    vals = final_snap.values
    assert vals["status"] == "completed"
    assert router.rewrite_calls == 2  # Caught first hallucination and retried once!
    tailored = vals["tailored_cv"]
    assert "Kubernetes" not in tailored["reordered_skills"]
    assert tailored["bullet_rewrites"][0]["proposed"] == "Engineered FastAPI APIs serving 5k daily requests."
    assert tailored["bullet_rewrites"][0]["audit_passed"] is True


async def test_graph_reverts_bullet_after_persistent_fabrication():
    settings = Settings(app_env="development")
    router = FakeLLMRouter(settings, fabricate_always=True)
    graph = build_copilot_graph(MemorySaver(), settings, llm_router=router)
    cfg = {"configurable": {"thread_id": "test-thread-2", "file_bytes": _make_pdf()}}

    await graph.ainvoke(
        {"session_id": "s2", "user_id": "u1", "source_filename": "nadia.pdf", "audit_retry_count": 0},
        config=cfg,
    )
    snap1 = await graph.aget_state({"configurable": {"thread_id": "test-thread-2"}})
    intr1 = snap1.tasks[0].interrupts[0].value

    await graph.ainvoke(
        Command(
            resume={
                "profile": intr1["profile"],
                "jd_raw_text": "We need a Mid Backend Engineer experienced in FastAPI and Redis caching pipelines.",
                "target_role": "Backend Engineer",
                "company_name": "BetaCo",
            }
        ),
        config={"configurable": {"thread_id": "test-thread-2"}},
    )
    await graph.ainvoke(
        Command(resume={"answers": [{"question_id": "q-1", "answer": "", "skipped": True}]}),
        config={"configurable": {"thread_id": "test-thread-2"}},
    )
    vals = (await graph.aget_state({"configurable": {"thread_id": "test-thread-2"}})).values
    bullet = vals["tailored_cv"]["bullet_rewrites"][0]
    assert bullet["reverted_to_original"] is True
    assert bullet["proposed"] == "Built FastAPI APIs serving 5k daily requests."
    assert vals["tailored_cv"]["total_reverted"] == 1
