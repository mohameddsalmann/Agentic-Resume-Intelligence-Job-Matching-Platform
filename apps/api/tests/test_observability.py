"""Unit tests for Langfuse v5 observability config and no-op safety."""

from app.config import Settings
from app.llm.observability import (
    flush_langfuse,
    is_langfuse_enabled,
    llm_generation_span,
    node_span,
    shutdown_langfuse,
    workflow_trace,
)


def test_langfuse_base_url_resolution() -> None:
    s1 = Settings(
        _env_file=None,  # type: ignore[call-arg]
        langfuse_base_url="https://us.cloud.langfuse.com/",
        langfuse_host="https://cloud.langfuse.com",
    )
    assert s1.resolved_langfuse_base_url == "https://us.cloud.langfuse.com"

    s2 = Settings(
        _env_file=None,  # type: ignore[call-arg]
        langfuse_base_url="",
        langfuse_host="https://eu.cloud.langfuse.com/",
    )
    assert s2.resolved_langfuse_base_url == "https://eu.cloud.langfuse.com"


def test_langfuse_noop_when_keys_unset() -> None:
    s = Settings(_env_file=None, langfuse_public_key="", langfuse_secret_key="")  # type: ignore[call-arg]
    assert is_langfuse_enabled(s) is False

    with workflow_trace(
        s,
        name="ingest-and-extract-cv",
        session_id="sess-1",
        user_id="user-1",
        feature="cv-ingestion",
    ) as root:
        root.update(output={"status": "ok"})
        with node_span(s, name="ingest-resume", as_type="tool") as nspan:
            nspan.update(output={"page_count": 1})
            with llm_generation_span(
                s, name="extract-profile", provider="google", model="gemini-3.1-flash-lite"
            ) as gen:
                gen.update(usage_details={"input": 10, "output": 5, "total": 15})

    flush_langfuse(s)
    shutdown_langfuse(s)
