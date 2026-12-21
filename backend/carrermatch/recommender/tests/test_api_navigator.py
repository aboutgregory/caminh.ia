"""POST /navigator/routes: rotas do navegador, com corte da prévia no backend (D1)."""

import uuid

import httpx
import pytest
from fastapi.testclient import TestClient

from carrermatch.api.auth import get_terra_fertil
from carrermatch.api.routes.navigator import PREVIEW_STEPS
from carrermatch.config import get_settings
from carrermatch.integrations.terra_fertil import TerraFertilClient
from carrermatch.main import create_app
from carrermatch.recommender.tests.personas import SAMUEL_MEDINA

TOKENS = {"t-semente": "semente", "t-grao": "grao", "t-especialista": "especialista", "t-comunidade": None}


def handler(request: httpx.Request) -> httpx.Response:
    token = request.headers["Authorization"].removeprefix("Bearer ")
    if token not in TOKENS and token != "t-fora":
        return httpx.Response(401, json={})
    if request.url.path == "/auth/v1/user":
        return httpx.Response(200, json={"id": str(uuid.uuid4()), "email": "m@exemplo.com"})
    if request.url.path == "/rest/v1/rpc/caminhia_membership":
        return httpx.Response(200, json=[{"plan": TOKENS[token]}] if token in TOKENS else [])
    return httpx.Response(404)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    get_settings.cache_clear()
    app = create_app()
    tf = TerraFertilClient("https://tf.exemplo.co", "anon", transport=httpx.MockTransport(handler))
    app.dependency_overrides[get_terra_fertil] = lambda: tf
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
    get_settings.cache_clear()


def plan(client, token=None, **extra):
    body = {"role_slug": "personal_trainer", "experiences": list(SAMUEL_MEDINA), **extra}
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.post("/navigator/routes", json=body, headers=headers)


def test_anonymous_gets_preview_with_locked_steps(client):
    res = plan(client)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["access"] == "previa"
    assert [r["pace"] for r in body["routes"]] == ["rapida", "equilibrada", "profunda"]
    for r in body["routes"]:
        assert len(r["steps"]) == min(PREVIEW_STEPS, r["total_steps"])
        assert r["locked_steps"] == r["total_steps"] - len(r["steps"])
        assert r["bridge_role"] is None


@pytest.mark.parametrize("token", ["t-semente", "t-grao", "t-especialista"])
def test_premium_plans_get_full_route(client, token):
    body = plan(client, token).json()
    assert body["access"] == "completo"
    assert all(r["locked_steps"] == 0 and len(r["steps"]) == r["total_steps"] for r in body["routes"])


@pytest.mark.parametrize("token", ["t-comunidade", "t-fora"])
def test_community_and_non_members_get_preview(client, token):
    assert plan(client, token).json()["access"] == "previa"


def test_invalid_token_is_401(client):
    assert plan(client, "t-ruim").status_code == 401


def test_unknown_role_is_404_without_echo(client):
    res = plan(client, role_slug="cargo_inexistente")
    assert res.status_code == 404 and "cargo_inexistente" not in res.text


def test_bad_hours_rejected(client):
    assert plan(client, hours_per_week=7).status_code == 422


def test_skills_partition(client):
    body = plan(client, "t-grao").json()
    assert body["met_skills"] or body["gap_skills"]
    assert not set(body["met_skills"]) & set(body["gap_skills"])
