"""Protocol for pluggable CV parsers (Tier 1 fast, Tier 2 VLM API, Tier 3 local OCR)."""

from typing import Protocol

from app.schemas.ingestion import ParseResult


class ResumeParser(Protocol):
    async def parse(
        self,
        file_bytes: bytes,
        filename: str,
        *,
        user_id: str | None = None,
        session_id: str | None = None,
    ) -> ParseResult: ...
