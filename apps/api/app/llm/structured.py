"""Strict Pydantic v2 structured output extraction with compact schema + repair loop."""

import json
import re

from pydantic import BaseModel, ValidationError

from app.llm.client import LLMRouter, TokenUsageTracker

_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)```", re.IGNORECASE)


def extract_json_object(raw: str) -> object:
    """Robustly pull a JSON object out of raw LLM text (never returns partial dicts)."""
    text = raw.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    fence_match = _FENCE_RE.search(text)
    if fence_match:
        try:
            return json.loads(fence_match.group(1).strip())
        except json.JSONDecodeError:
            pass

    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        return json.loads(text[start : end + 1])

    raise ValueError("Model output did not contain a valid JSON object.")


async def generate_structured[T: BaseModel](
    router: LLMRouter,
    schema: type[T],
    *,
    system: str,
    user: str,
    temperature: float = 0.1,
    max_repairs: int = 2,
    fast_mode: bool = False,
    span_name: str = "",
    tracker: TokenUsageTracker | None = None,
    byok_api_key: str | None = None,
    byok_base_url: str | None = None,
    byok_model: str | None = None,
) -> T:
    """Call LLMRouter and validate against Pydantic v2 schema, repairing on failure."""
    schema_hint = json.dumps(
        schema.model_json_schema(),
        ensure_ascii=False,
        separators=(",", ":"),
    )
    full_system = (
        f"{system}\n\n"
        "Respond with ONLY a single valid JSON object strictly matching this JSON Schema:\n"
        f"{schema_hint}"
    )

    prompt = user
    last_error: str = ""
    for attempt in range(max_repairs + 1):
        raw, _provider = await router.complete_json(
            system=full_system,
            user=prompt,
            temperature=temperature if attempt == 0 else 0.0,
            fast_mode=fast_mode,
            span_name=span_name or schema.__name__,
            tracker=tracker,
            byok_api_key=byok_api_key,
            byok_base_url=byok_base_url,
            byok_model=byok_model,
        )
        try:
            parsed = extract_json_object(raw)
            return schema.model_validate(parsed)
        except (ValueError, ValidationError, json.JSONDecodeError) as exc:
            last_error = str(exc)[:1200]
            prompt = (
                f"{user}\n\n"
                "Your previous response failed strict JSON/schema validation.\n"
                f"Validation error:\n{last_error}\n\n"
                "Return ONLY the corrected valid JSON object matching the schema."
            )

    raise RuntimeError(f"Failed to produce valid {schema.__name__} after {max_repairs + 1} attempts: {last_error}")
