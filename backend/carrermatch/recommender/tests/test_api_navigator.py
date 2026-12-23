"""POST /navigator/routes: rotas do navegador, com corte da prévia no backend (D1)."""

import uuid

import httpx
import pytest
from fastapi.testclient import TestClient

from carrermatch.api.auth import get_terra_fertil
from carrermatch.api.deps import AppServices
from carrermatch.api.routes.navigator import PREVIEW_STEPS
from carrermatch.config import get_settings
from carrermatch.integrations.terra_fertil import TerraFertilClient
from carrermatch.main import create_app
from carrermatch.recommender.repositories.navigator_repo import InMemoryNavigatorStore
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


# ---------------------------------------------------------------- rota salva (D6–D9)

# a mesma pessoa em todas as chamadas: o id vem de /auth/v1/user
PERSON = str(uuid.uuid4())


def person_handler(request: httpx.Request) -> httpx.Response:
    token = request.headers["Authorization"].removeprefix("Bearer ")
    if request.url.path == "/auth/v1/user":
        if token not in TOKENS:
            return httpx.Response(401, json={})
        return httpx.Response(200, json={"id": PERSON, "email": "m@exemplo.com"})
    return handler(request)


@pytest.fixture
def saved_client(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    get_settings.cache_clear()
    app = create_app()
    tf = TerraFertilClient("https://tf.exemplo.co", "anon", transport=httpx.MockTransport(person_handler))
    app.dependency_overrides[get_terra_fertil] = lambda: tf
    with TestClient(app, raise_server_exceptions=False) as c:
        base: AppServices = app.state.services
        base.navigator_store = InMemoryNavigatorStore()
        yield c
    get_settings.cache_clear()


def auth(token="t-grao"):
    return {"Authorization": f"Bearer {token}"}


def save(c, token="t-grao", **extra):
    body = {"role_slug": "personal_trainer", "experiences": list(SAMUEL_MEDINA), "pace": "equilibrada", **extra}
    return c.post("/navigator/me", json=body, headers=auth(token))


def test_save_requires_premium(saved_client):
    assert save(saved_client, "t-comunidade").status_code == 403
    assert saved_client.post("/navigator/me", json={}).status_code in (401, 422)


def test_save_then_read_progress_and_level(saved_client):
    res = save(saved_client)
    assert res.status_code == 200, res.text
    route = res.json()
    assert route["progress"] == 0 and route["level"] == 1 and route["done_steps"] == 0
    assert route["pace"] == "equilibrada" and route["target_slug"] == "personal_trainer"
    keys = [s["key"] for s in route["steps"]]
    for key in keys[:-1]:
        r = saved_client.post(f"/navigator/me/steps/{key}", json={"done": True}, headers=auth())
        assert r.status_code == 200, r.text
    me = saved_client.get("/navigator/me", headers=auth()).json()
    assert me["done_steps"] == len(keys) - 1
    assert me["next_steps"] == [route["steps"][-1]["title"]]
    assert me["level"] >= 4


def test_undo_step_and_evidence_kept_private(saved_client):
    key = save(saved_client).json()["steps"][0]["key"]
    r = saved_client.post(f"/navigator/me/steps/{key}", json={"done": True, "evidence": "fiz o curso X"}, headers=auth())
    assert r.json()["steps"][0]["evidence"] == "fiz o curso X"
    r = saved_client.post(f"/navigator/me/steps/{key}", json={"done": False}, headers=auth())
    assert r.json()["steps"][0]["done"] is False and r.json()["steps"][0]["evidence"] is None


def test_unknown_step_404(saved_client):
    save(saved_client)
    assert saved_client.post("/navigator/me/steps/trilha:nao_existe", json={"done": True}, headers=auth()).status_code == 404


def test_get_without_route_is_404(saved_client):
    assert saved_client.get("/navigator/me", headers=auth()).status_code == 404
    assert saved_client.get("/navigator/me").status_code == 401


def test_saving_again_archives_previous(saved_client):
    save(saved_client)
    second = save(saved_client, pace="rapida").json()
    assert saved_client.get("/navigator/me", headers=auth()).json()["pace"] == second["pace"] == "rapida"


def test_share_link_is_public_and_hides_notes(saved_client):
    key = save(saved_client).json()["steps"][0]["key"]
    saved_client.post(f"/navigator/me/steps/{key}", json={"done": True, "evidence": "nota pessoal"}, headers=auth())
    code = saved_client.post("/navigator/me/share", json={"enabled": True}, headers=auth()).json()["share_code"]
    assert code and len(code) >= 16
    public = saved_client.get(f"/navigator/shared/{code}")
    assert public.status_code == 200
    body = public.json()
    assert body["done_steps"] == 1 and body["share_code"] is None
    assert "nota pessoal" not in public.text and "m@exemplo.com" not in public.text
    saved_client.post("/navigator/me/share", json={"enabled": False}, headers=auth())
    assert saved_client.get(f"/navigator/shared/{code}").status_code == 404


def test_bad_share_code_rejected(saved_client):
    assert saved_client.get("/navigator/shared/curto").status_code == 422
