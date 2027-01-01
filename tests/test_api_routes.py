"""Tests for the FastAPI application and the multi-agent pipeline."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api.routes import AGENTS_AVAILABLE, app  # noqa: E402

try:
    from fastapi.testclient import TestClient

    client = TestClient(app)
except Exception:  # pragma: no cover - the test client needs httpx
    client = None


@pytest.mark.skipif(client is None, reason="fastapi test client is unavailable")
def test_health_endpoint_reports_a_healthy_service():
    response = client.get("/health")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["agents_available"] is AGENTS_AVAILABLE


@pytest.mark.skipif(client is None, reason="fastapi test client is unavailable")
def test_config_endpoint_lists_the_supported_formats():
    response = client.get("/api/config")
    assert response.status_code == 200

    payload = response.json()
    assert "markdown" in payload["supported_formats"]
    assert "html" in payload["supported_formats"]
    assert "GitHub" in payload["supported_repositories"]


@pytest.mark.skipif(client is None, reason="fastapi test client is unavailable")
def test_analyze_rejects_a_missing_repository_url():
    response = client.post("/api/analyze", json={})
    assert response.status_code == 422


@pytest.mark.skipif(client is None, reason="fastapi test client is unavailable")
def test_status_endpoint_returns_404_for_an_unknown_workflow():
    response = client.get("/api/status/does-not-exist")
    assert response.status_code == 404


@pytest.mark.skipif(client is None, reason="fastapi test client is unavailable")
def test_workflows_endpoint_returns_a_list():
    response = client.get("/api/workflows")
    assert response.status_code == 200
    assert "total_active" in response.json()


def test_agents_are_available():
    """The real agent pipeline must be importable, not the simulation mode."""
    assert AGENTS_AVAILABLE is True