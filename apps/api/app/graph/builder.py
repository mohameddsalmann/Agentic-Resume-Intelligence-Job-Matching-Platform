"""Compile the durable Candidate Copilot LangGraph StateGraph."""

from typing import Any

from langgraph.graph import END, START, StateGraph

from app.config import Settings
from app.graph.nodes import make_nodes
from app.graph.state import CopilotState
from app.llm.client import LLMRouter


def _route_after_audit(state: CopilotState) -> str:
    if not state.get("audit_passed", True) and int(state.get("audit_retry_count", 0)) < 2:
        return "rewrite_resume"
    return "recompute_coverage"


def build_copilot_graph(
    checkpointer: Any,
    settings: Settings,
    llm_router: LLMRouter | None = None,
) -> Any:
    router = llm_router or LLMRouter(settings)
    nodes = make_nodes(settings, router)

    builder = StateGraph(CopilotState)
    builder.add_node("ingest_resume", nodes["ingest_resume"])
    builder.add_node("extract_profile", nodes["extract_profile"])
    builder.add_node("review_profile_interrupt", nodes["review_profile_interrupt"])
    builder.add_node("ingest_and_parse_jd", nodes["ingest_and_parse_jd"])
    builder.add_node("match_requirements", nodes["match_requirements"])
    builder.add_node("plan_clarifications", nodes["plan_clarifications"])
    builder.add_node("clarify_gaps_interrupt", nodes["clarify_gaps_interrupt"])
    builder.add_node("rewrite_resume", nodes["rewrite_resume"])
    builder.add_node("audit_rewrites", nodes["audit_rewrites"])
    builder.add_node("recompute_coverage", nodes["recompute_coverage"])

    builder.add_edge(START, "ingest_resume")
    builder.add_edge("ingest_resume", "extract_profile")
    builder.add_edge("extract_profile", "review_profile_interrupt")
    builder.add_edge("review_profile_interrupt", "ingest_and_parse_jd")
    builder.add_edge("ingest_and_parse_jd", "match_requirements")
    builder.add_edge("match_requirements", "plan_clarifications")
    builder.add_edge("plan_clarifications", "clarify_gaps_interrupt")
    builder.add_edge("clarify_gaps_interrupt", "rewrite_resume")
    builder.add_edge("rewrite_resume", "audit_rewrites")
    builder.add_conditional_edges(
        "audit_rewrites",
        _route_after_audit,
        {
            "rewrite_resume": "rewrite_resume",
            "recompute_coverage": "recompute_coverage",
        },
    )
    builder.add_edge("recompute_coverage", END)

    return builder.compile(checkpointer=checkpointer)
