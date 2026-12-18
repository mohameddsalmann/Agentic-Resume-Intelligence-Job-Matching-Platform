"""Unit tests for v1.5 provider failover order, Langfuse no-op/telemetry, parallel JD parsing, and master reuse."""

import json
from typing import Any

import pytest

from app.config import Settings
from app.graph.nodes import make_nodes
from app.llm.client import TokenUsageTracker, build_provider_chain
from app.llm.observability import is_langfuse_enabled, llm_generation_span


def test_provider_chain_order_byok_groq_google_openrouter_ollama() -> None:
    s = Settings(
        groq_api_key="gsk_test",
        groq_models="openai/gpt-oss-120b",
        google_api_key="AIza_test",
        google_models="gemini-3-flash-preview",
        openrouter_api_key="sk_or_test",
        openrouter_models="z-ai/glm-5.3:free",
        ollama_base_url="http://localhost:11434/v1",
        ollama_model="llama3.2",
    )
    chain = build_provider_chain(
        s,
        byok_api_key="sk_byok",
        byok_base_url="https://example.com/v1",
        byok_model="custom-model",
    )
    kinds = [c.provider_kind for c in chain]
    assert kinds == ["byok", "google", "groq", "openrouter", "ollama"]


def test_langfuse_noop_when_keys_empty() -> None:
    s = Settings(_env_file=None, langfuse_public_key="", langfuse_secret_key="")  # type: ignore[call-arg]
    assert is_langfuse_enabled(s) is False
    with llm_generation_span(
        s,
        name="extract-profile",
        provider="google",
        model="gemini-3.1-flash-lite",
    ) as gen:
        gen.update(
            output={"status": "ok"},
            usage_details={"input": 10, "output": 20, "total": 30},
        )


class _StubRouter:
    def __init__(self) -> None:
        self.calls: list[str] = []

    async def complete_json(
        self,
        *,
        system: str,
        user: str,
        temperature: float = 0.1,
        fast_mode: bool = False,
        span_name: str = "",
        tracker: TokenUsageTracker | None = None,
        byok_api_key: str | None = None,
        byok_base_url: str | None = None,
        byok_model: str | None = None,
    ) -> tuple[str, str]:
        self.calls.append(span_name)
        assert fast_mode is True
        if '"title":"CandidateProfile"' in system or '"title": "CandidateProfile"' in system:
            return json.dumps({"contact": {"full_name": "Test User"}, "skills": ["Python"]}), "groq:stub"
        if '"title":"JDAnalysis"' in system or '"title": "JDAnalysis"' in system:
            return json.dumps(
                {
                    "role_title": "AI Engineer",
                    "company_name": "Acme",
                    "requirements": [
                        {
                            "id": "req-1",
                            "label": "Python experience",
                            "priority": "must_have",
                            "jd_quote": "Python experience",
                        }
                    ],
                }
            ), "groq:stub"
        return "{}", "groq:stub"


@pytest.mark.asyncio
async def test_parallel_upfront_jd_parsing_and_skip_reparse() -> None:
    router = _StubRouter()
    nodes = make_nodes(Settings(), router)  # type: ignore[arg-type]
    state: dict[str, Any] = {
        "source_markdown": "[P1:L1] Test User Python",
        "hyperlinks": [],
        "jd_raw_text": "We are hiring an AI Engineer with strong Python experience and FastAPI background.",
    }
    res = await nodes["extract_profile"](state, {"configurable": {}})
    assert "extract_profile" in router.calls
    assert "parse_jd_parallel" in router.calls
    assert res["jd_analysis"]["role_title"] == "AI Engineer"

    # ingest_and_parse_jd reuses pre-parsed jd_analysis with ZERO extra LLM call
    state.update(res)
    calls_before = len(router.calls)
    await nodes["ingest_and_parse_jd"](state, {"configurable": {}})
    assert len(router.calls) == calls_before


@pytest.mark.asyncio
async def test_saved_master_profile_reuse_skips_parse_and_extract() -> None:
    router = _StubRouter()
    nodes = make_nodes(Settings(), router)  # type: ignore[arg-type]
    state: dict[str, Any] = {
        "source_markdown": "[P1:L1] Saved User",
        "profile": {"contact": {"full_name": "Saved User"}, "skills": ["Python"]},
        "jd_raw_text": "",
    }
    r1 = await nodes["ingest_resume"](state, {"configurable": {}})
    r2 = await nodes["extract_profile"](state, {"configurable": {}})
    assert r1["status"] == "ingesting"
    assert r2["status"] == "awaiting_profile_review"
    assert router.calls == []
