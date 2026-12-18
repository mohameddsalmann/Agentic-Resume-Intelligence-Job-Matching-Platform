"""Optional Langfuse v5.3+ observability layer following official Langfuse best practices.

Architecture:
- Root `agent` trace per HITL workflow turn (`ingest-and-extract-cv`, `match-and-plan-gaps`,
  `tailor-and-audit-cv`) tied together by `session_id` and `user_id` via `propagate_attributes`.
- Nested node spans with semantic Langfuse observation types (`tool`, `chain`, `evaluator`,
  `guardrail`) and active verb-first low-cardinality names.
- Nested `generation` observations wrapping each LLM call with real start/end latency,
  model name, model parameters, and input/output token usage details.
- Strict privacy contract: never logs raw CV text, personal emails/phones, or BYOK API keys —
  only structured operational inputs/outputs and telemetry metadata.
- Zero-overhead no-op when `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` are unset.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from contextlib import contextmanager, suppress
from typing import Any, Literal

from app.config import Settings

logger = logging.getLogger(__name__)

ObservationKind = Literal[
    "span",
    "agent",
    "tool",
    "chain",
    "retriever",
    "evaluator",
    "guardrail",
    "generation",
    "embedding",
]

_client_cache: dict[tuple[str, str, str, str], Any] = {}


class _NoOpObservation:
    """Safe no-op handle returned when Langfuse is disabled or unavailable."""

    def update(self, **kwargs: Any) -> None:
        return None


def is_langfuse_enabled(settings: Settings) -> bool:
    return bool(settings.langfuse_public_key and settings.langfuse_secret_key)


def get_langfuse_client(settings: Settings) -> Any | None:
    if not is_langfuse_enabled(settings):
        return None
    base_url = settings.resolved_langfuse_base_url
    cache_key = (
        settings.langfuse_public_key,
        settings.langfuse_secret_key,
        base_url,
        settings.app_env,
    )
    if cache_key in _client_cache:
        return _client_cache[cache_key]
    try:
        from langfuse import Langfuse

        client = Langfuse(
            public_key=settings.langfuse_public_key,
            secret_key=settings.langfuse_secret_key,
            base_url=base_url,
            environment=settings.app_env,
        )
        _client_cache[cache_key] = client
        logger.info("Langfuse observability enabled (base_url=%s, env=%s).", base_url, settings.app_env)
        return client
    except Exception as exc:
        logger.warning("Langfuse init skipped: %s", type(exc).__name__)
        _client_cache[cache_key] = None
        return None


@contextmanager
def workflow_trace(
    settings: Settings,
    *,
    name: str,
    session_id: str,
    user_id: str,
    feature: str,
    tags: list[str] | None = None,
    input_summary: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
) -> Iterator[Any]:
    """Create a root Langfuse trace (`as_type='agent'`) with propagated session/user attributes."""
    client = get_langfuse_client(settings)
    if client is None:
        yield _NoOpObservation()
        return

    from langfuse import propagate_attributes

    trace_meta: dict[str, Any] = {
        "feature": feature,
        "app_env": settings.app_env,
        **(metadata or {}),
    }
    trace_tags = list(tags or ["candidate-copilot", feature])

    try:
        with (
            client.start_as_current_observation(
                name=name,
                as_type="agent",
                input=input_summary or {"feature": feature},
                metadata=trace_meta,
            ) as root_obs,
            propagate_attributes(
                user_id=user_id or None,
                session_id=session_id or None,
                trace_name=name,
                tags=trace_tags,
                metadata=trace_meta,
                environment=settings.app_env,
            ),
        ):
            try:
                yield root_obs
            except Exception as exc:
                with suppress(Exception):
                    root_obs.update(
                        level="ERROR",
                        status_message=f"{type(exc).__name__}: {str(exc)[:300]}",
                        output={"status": "failed", "error_type": type(exc).__name__},
                    )
                raise
    finally:
        flush_langfuse(settings)


@contextmanager
def node_span(
    settings: Settings,
    *,
    name: str,
    as_type: ObservationKind = "chain",
    input_summary: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
) -> Iterator[Any]:
    """Nest a LangGraph node execution span inside the current Langfuse trace."""
    client = get_langfuse_client(settings)
    if client is None:
        yield _NoOpObservation()
        return

    with client.start_as_current_observation(
        name=name,
        as_type=as_type,
        input=input_summary,
        metadata=metadata,
    ) as obs:
        try:
            yield obs
        except Exception as exc:
            with suppress(Exception):
                obs.update(
                    level="ERROR",
                    status_message=f"{type(exc).__name__}: {str(exc)[:300]}",
                    output={"status": "failed", "error_type": type(exc).__name__},
                )
            raise


@contextmanager
def llm_generation_span(
    settings: Settings,
    *,
    name: str,
    provider: str,
    model: str,
    model_parameters: dict[str, Any] | None = None,
    input_summary: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
) -> Iterator[Any]:
    """Wrap a single LLM API call as a nested `generation` observation with real timing."""
    client = get_langfuse_client(settings)
    if client is None:
        yield _NoOpObservation()
        return

    gen_meta: dict[str, Any] = {"provider": provider, **(metadata or {})}
    with client.start_as_current_observation(
        name=name,
        as_type="generation",
        model=model,
        model_parameters=model_parameters,
        input=input_summary,
        metadata=gen_meta,
    ) as gen:
        yield gen


def flush_langfuse(settings: Settings) -> None:
    client = get_langfuse_client(settings)
    if client is None:
        return
    with suppress(Exception):
        client.flush()


def shutdown_langfuse(settings: Settings) -> None:
    client = get_langfuse_client(settings)
    if client is None:
        return
    with suppress(Exception):
        client.flush()
        client.shutdown()
