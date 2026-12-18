"""Application settings loaded from environment variables."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    allowed_origins: str = "http://localhost:3000"

    # Supabase
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_db_url: str = ""
    supabase_db_pool_mode: str = "session"  # session | transaction
    supabase_storage_bucket: str = "resumes"

    # Postgres daily quotas
    quota_anon_daily_limit: int = 2
    quota_auth_daily_limit: int = 5
    session_lock_seconds: int = 360

    # LLM Providers (ordered fallback chain)
    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_models: str = "z-ai/glm-5.3:free,nvidia/nemotron-3.5-super-vl:free"

    google_api_key: str = ""
    google_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    google_models: str = "gemini-3.1-flash-lite,gemini-3-flash-preview,gemini-2.5-flash"
    google_vlm_model: str = "gemini-2.5-flash"

    groq_api_key: str = ""
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_models: str = "qwen/qwen3.8-27b,openai/gpt-oss-120b"

    ollama_base_url: str = ""
    ollama_model: str = "llama3.2"

    llm_timeout_seconds: float = 35.0
    llm_max_repair_attempts: int = 2

    # Tier 2 VLM Fallback API
    vlm_api_key: str = ""
    vlm_base_url: str = "https://openrouter.ai/api/v1"
    vlm_model: str = "nvidia/nemotron-3.5-super-vl:free"

    # Tier 3 Local OCR Adapter (dev/eval only)
    local_ocr_enabled: bool = False
    local_ocr_endpoint: str = ""

    # JD Fetcher
    firecrawl_api_key: str = ""

    # Langfuse Observability (activates automatically when both keys are set)
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_base_url: str = ""
    langfuse_host: str = "https://cloud.langfuse.com"

    # Guardrails
    max_upload_bytes: int = Field(default=5 * 1024 * 1024)  # 5 MB
    max_cv_chars: int = 25000
    max_jd_chars: int = 15000
    max_vlm_pages: int = 3

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def has_supabase_db(self) -> bool:
        return bool(self.supabase_db_url)

    @property
    def has_supabase_auth(self) -> bool:
        return bool(self.supabase_url or self.supabase_jwt_secret)

    @property
    def resolved_langfuse_base_url(self) -> str:
        return (self.langfuse_base_url or self.langfuse_host or "https://cloud.langfuse.com").rstrip("/")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
