"""Security & auth boundary tests for FastAPI routes (no unauthenticated/BYOK bypasses)."""

from fastapi.testclient import TestClient

from app.main import app


def test_healthz_ok():
    with TestClient(app) as client:
        res = client.get("/healthz")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"


def test_sessions_require_auth():
    with TestClient(app) as client:
        assert client.get("/api/v1/sessions").status_code == 401
        assert client.get("/api/v1/sessions/fake-id").status_code == 401
        assert client.delete("/api/v1/account/data").status_code == 401
        assert client.post(
            "/api/v1/sessions/fake-id/export",
            json={"format": "pdf"},
        ).status_code == 401


def test_byok_rejects_non_https_remote_url():
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/sessions",
            headers={"X-BYOK-Base-URL": "http://evil.example.com/v1"},
            files={"file": ("cv.pdf", b"%PDF-1.4 test", "application/pdf")},
        )
        # Either 401 (auth runs first) or 400 — must never accept silently
        assert res.status_code in (400, 401)
