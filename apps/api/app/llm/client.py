"""Provider-agnostic LLM client with ultra-fast Groq -> Gemini -> OpenRouter failover + Langfuse."""

import logging
import time
from dataclasses import dataclass, field

from openai import AsyncOpenAI, AuthenticationError, NotFoundError, PermissionDeniedError
from openai.types.chat import ChatCompletionMessageParam

from app.config import Settings
from app.llm.observability import llm_generation_span

logger = logging.getLogger(__name__)


@dataclass
class ProviderSpec:
    label: str
    api_key: str
    base_url: str
    model: str
    provider_kind: str  # byok | groq | google | openrouter | ollama


@dataclass
class TokenUsageTracker:
    calls: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_latency_ms: int = 0
    providers_used: list[str] = field(default_factory=list)

    def record(self, provider: str, prompt: int, completion: int, latency_ms: int) -> None:
        self.calls += 1
        self.prompt_tokens += prompt
        self.completion_tokens += completion
        self.total_latency_ms += latency_ms
        if provider not in self.providers_used:
            self.providers_used.append(provider)

    def to_dict(self) -> dict[str, object]:
        return {
            "calls": self.calls,
            "prompt_tokens": self.prompt_tokens,
            "completion_tokens": self.completion_tokens,
            "total_latency_ms": self.total_latency_ms,
            "providers_used": list(self.providers_used),
        }


def build_provider_chain(
    settings: Settings,
    *,
    byok_api_key: str | None = None,
    byok_base_url: str | None = None,
    byok_model: str | None = None,
) -> list[ProviderSpec]:
    chain: list[ProviderSpec] = []

    # 0. User-supplied BYOK key always takes top priority (never logged or persisted!)
    if byok_api_key:
        base_url = byok_base_url or settings.openrouter_base_url
        models = (
            [byok_model]
            if byok_model
            else [m.strip() for m in settings.openrouter_models.split(",") if m.strip()]
        )
        for model in models:
            chain.append(
                ProviderSpec(
                    label=f"byok:{model}",
                    api_key=byok_api_key,
                    base_url=base_url,
                    model=model,
                    provider_kind="byok",
                )
            )

    # 1. Google Gemini fast & non-truncating primary (~1.1-7s full 3-page extraction with effort='none')
    if settings.google_api_key:
        for model in [m.strip() for m in settings.google_models.split(",") if m.strip()]:
            chain.append(
                ProviderSpec(
                    label=f"google:{model}",
                    api_key=settings.google_api_key,
                    base_url=settings.google_base_url,
                    model=model,
                    provider_kind="google",
                )
            )

    # 2. Groq ultra-fast secondary (sub-second JSON failover)
    if settings.groq_api_key:
        for model in [m.strip() for m in settings.groq_models.split(",") if m.strip()]:
            chain.append(
                ProviderSpec(
                    label=f"groq:{model}",
                    api_key=settings.groq_api_key,
                    base_url=settings.groq_base_url,
                    model=model,
                    provider_kind="groq",
                )
            )

    # 3. OpenRouter fallback
    if settings.openrouter_api_key:
        for model in [m.strip() for m in settings.openrouter_models.split(",") if m.strip()]:
            chain.append(
                ProviderSpec(
                    label=f"openrouter:{model}",
                    api_key=settings.openrouter_api_key,
                    base_url=settings.openrouter_base_url,
                    model=model,
                    provider_kind="openrouter",
                )
            )

    # 4. Optional local Ollama fallback
    if settings.ollama_base_url:
        chain.append(
            ProviderSpec(
                label=f"ollama:{settings.ollama_model}",
                api_key="ollama",
                base_url=settings.ollama_base_url,
                model=settings.ollama_model,
                provider_kind="ollama",
            )
        )

    return chain


class LLMRouter:
    """Calls OpenAI-compatible providers sequentially on error/429 with Langfuse telemetry."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self._clients: dict[tuple[str, str], AsyncOpenAI] = {}

    def _get_client(self, api_key: str, base_url: str) -> AsyncOpenAI:
        key = (base_url, api_key)
        client = self._clients.get(key)
        if client is None:
            client = AsyncOpenAI(
                api_key=api_key,
                base_url=base_url,
                timeout=self.settings.llm_timeout_seconds,
            )
            if len(self._clients) < 8:
                self._clients[key] = client
        return client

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
        chain = build_provider_chain(
            self.settings,
            byok_api_key=byok_api_key,
            byok_base_url=byok_base_url,
            byok_model=byok_model,
        )
        if not chain:
            raise RuntimeError(
                "No LLM provider configured. Set GROQ_API_KEY, GOOGLE_API_KEY, OPENROUTER_API_KEY, or supply a BYOK key."
            )

        last_err: Exception | None = None
        messages: list[ChatCompletionMessageParam] = [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]

        obs_name = (span_name or "complete-json").replace("_", "-")
        for attempt_idx, spec in enumerate(chain, start=1):
            client = self._get_client(spec.api_key, spec.base_url)
            start = time.perf_counter()
            model_params: dict[str, str | int | float | bool | None] = {
                "temperature": temperature,
                "fast_mode": fast_mode,
            }
            with llm_generation_span(
                self.settings,
                name=obs_name,
                provider=spec.provider_kind,
                model=spec.model,
                model_parameters=model_params,
                input_summary={
                    "task": obs_name,
                    "system_chars": len(system),
                    "user_chars": len(user),
                    "attempt": attempt_idx,
                },
                metadata={"provider_label": spec.label, "attempt": attempt_idx},
            ) as gen:
                try:
                    try:
                        if fast_mode and spec.provider_kind == "google":
                            resp = await client.chat.completions.create(
                                model=spec.model,
                                temperature=temperature,
                                response_format={"type": "json_object"},
                                reasoning_effort="none",
                                messages=messages,
                            )
                        elif fast_mode and spec.provider_kind == "openrouter":
                            resp = await client.chat.completions.create(
                                model=spec.model,
                                temperature=temperature,
                                response_format={"type": "json_object"},
                                extra_body={"reasoning": {"effort": "none"}},
                                messages=messages,
                            )
                        else:
                            resp = await client.chat.completions.create(
                                model=spec.model,
                                temperature=temperature,
                                response_format={"type": "json_object"},
                                messages=messages,
                            )
                    except (NotFoundError, AuthenticationError, PermissionDeniedError):
                        raise
                    except Exception:
                        # Graceful retry without response_format / reasoning override for stricter models
                        resp = await client.chat.completions.create(
                            model=spec.model,
                            temperature=temperature,
                            messages=messages,
                        )

                    content = (resp.choices[0].message.content or "").strip()
                    if not content:
                        raise RuntimeError(f"{spec.label} returned empty content")

                    elapsed_ms = int((time.perf_counter() - start) * 1000)
                    usage = getattr(resp, "usage", None)
                    pt = int(getattr(usage, "prompt_tokens", 0) or 0)
                    ct = int(getattr(usage, "completion_tokens", 0) or 0)
                    if tracker is not None:
                        tracker.record(spec.label, pt, ct, elapsed_ms)

                    gen.update(
                        output={"status": "ok", "output_chars": len(content)},
                        usage_details={"input": pt, "output": ct, "total": pt + ct},
                        metadata={"provider": spec.provider_kind, "latency_ms": elapsed_ms},
                    )
                    return content, spec.label
                except Exception as exc:
                    elapsed_ms = int((time.perf_counter() - start) * 1000)
                    last_err = exc
                    gen.update(
                        level="ERROR",
                        status_message=type(exc).__name__,
                        output={"status": "error", "error_type": type(exc).__name__},
                        metadata={"provider": spec.provider_kind, "latency_ms": elapsed_ms},
                    )
                    logger.warning("LLM provider %s failed: %s", spec.label, type(exc).__name__)

        raise RuntimeError(f"All LLM providers failed: {last_err}")
