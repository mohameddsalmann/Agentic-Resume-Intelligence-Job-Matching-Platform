"""Unit tests for the JD boilerplate/paywall quality gate."""

import pytest

from app.ingestion.jd_fetcher import validate_jd_text_quality


def test_clean_jd_passes():
    jd = (
        "We are seeking a Senior Backend Engineer to build scalable Python and FastAPI APIs. "
        "Responsibilities include designing PostgreSQL schemas, maintaining automated pytest suites, "
        "deploying Docker containers, and collaborating with product engineers across remote teams."
    )
    assert validate_jd_text_quality(jd) == jd


def test_cookie_wall_and_short_shell_rejected():
    with pytest.raises(ValueError, match="too short"):
        validate_jd_text_quality("Loading job...")

    shell = (
        "Please enable JavaScript and accept cookies to continue viewing this page. "
        "Access denied by Cloudflare security verification. Verify you are human before proceeding."
    )
    with pytest.raises(ValueError, match="cookie wall"):
        validate_jd_text_quality(shell)
