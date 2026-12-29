"""Login e planos pela Terra Fértil (Supabase do Repertório Digital)."""

import uuid

import httpx
import pytest
from fastapi.testclient import TestClient

from carrermatch.api.auth import get_terra_fertil
from carrermatch.config import get_settings
from carrermatch.integrations.terra_fertil import TerraFertilClient
from carrermatch.main import create_app

MEMBER = uuid.uuid4()
GOOD, OUTSIDER, BAD = "token-membro", "token-fora", "token-ruim"
PLANS = {GOOD: [{"plan": "semente"}], OUTSIDER: []}


def handler(request: httpx.Request) -> httpx.Response:
    assert request.headers["apikey"] == "anon-publica"
    token = request.headers["Authorization"].removeprefix("Bearer ")
    if request.url.path == "/auth/v1/user":
        if token == BAD:
            return httpx.Response(401, json={"msg": "invalid JWT"})
        uid = MEMBER if token == GOOD else uuid.uuid4()
        return httpx.Response(200, json={"id": str(uid), "email": "membro@exemplo.com"})
    if request.url.path == "/rest/v1/rpc/caminhia_membership":
        return httpx.Response(200, json=PLANS[token])
    return httpx.Response(404)


def down(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("fora do ar")


@pytest.fixture
def make_client(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    get_settings.cache_clear()

    def build(transport_handler):
        app = create_app()
        tf = TerraFertilClient("https://tf.exemplo.co", "anon-publica", transport=httpx.MockTransport(transport_handler))
        app.dependency_overrides[get_terra_fertil] = lambda: tf
        return TestClient(app, raise_server_exceptions=False)

    yield build
    get_settings.cache_clear()


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_member_gets_plan(make_client):
    with make_client(handler) as client:
        res = client.get("/users/me/membership", headers=bearer(GOOD))
    assert res.status_code == 200
    assert res.json() == {"active": True, "plan": "semente"}


def test_logged_in_but_not_in_terra_fertil_has_no_plan(make_client):
    with make_client(handler) as client:
        res = client.get("/users/me/membership", headers=bearer(OUTSIDER))
    assert res.json() == {"active": False, "plan": None}


def test_null_plan_is_comunidade():
    import asyncio

    def h(request):
        if request.url.path.endswith("caminhia_membership"):
            return httpx.Response(200, json=[{"plan": None}])
        return httpx.Response(404)

    tf = TerraFertilClient("https://tf.exemplo.co", "k", transport=httpx.MockTransport(h))
    m = asyncio.run(tf.membership("t"))
    assert (m.active, m.plan) == (True, "comunidade")


def test_rejected_token_is_401_never_anonymous(make_client):
    with make_client(handler) as client:
        res = client.get("/users/me/membership", headers=bearer(BAD))
    assert res.status_code == 401
    assert BAD not in res.text


def test_terra_fertil_down_is_503(make_client):
    with make_client(down) as client:
        res = client.get("/users/me/membership", headers=bearer(GOOD))
    assert res.status_code == 503


def test_membership_requires_login(make_client):
    with make_client(handler) as client:
        assert client.get("/users/me/membership").status_code == 401
