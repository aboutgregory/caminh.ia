"""Terra Fértil (Supabase do Repertório Digital) como provedor de identidade e de planos.

O caminh.ia roda em repertorio.bho.digital/caminho, na mesma origem do Repertório: a sessão do
Supabase da Terra Fértil vale para os dois. Aqui o backend:

- valida o token do membro no próprio Supabase da Terra Fértil (`/auth/v1/user`), o que funciona com
  qualquer algoritmo de assinatura do projeto, sem guardar segredo de JWT da Terra Fértil;
- lê o plano do membro pela função `public.caminhia_membership()` (security definer, só devolve o plano
  de quem chama; ver repertorio-digital/supabase/sql/caminhia_membership.sql).

Só usa a chave pública (anon) da Terra Fértil: nenhuma chave de serviço deles fica com o caminh.ia.
"""

from __future__ import annotations

import hashlib
import logging
import time
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

import httpx

log = logging.getLogger("carrermatch.terra_fertil")

Plan = Literal["comunidade", "semente", "grao", "especialista"]
_PLANS: frozenset[str] = frozenset({"comunidade", "semente", "grao", "especialista"})


class TerraFertilUnavailable(Exception):
    """A Terra Fértil não respondeu: o chamador decide (nunca vira 'anônimo' em silêncio)."""


@dataclass(frozen=True, slots=True)
class TerraFertilUser:
    id: UUID
    email: str | None


@dataclass(frozen=True, slots=True)
class Membership:
    active: bool
    plan: Plan | None


NOT_MEMBER = Membership(active=False, plan=None)


class TerraFertilClient:
    def __init__(
        self,
        url: str,
        anon_key: str,
        timeout_s: float = 6.0,
        transport: httpx.AsyncBaseTransport | None = None,   # injetável em testes
        cache_ttl_s: float = 60.0,
    ) -> None:
        self._base = url.rstrip("/")
        self._key = anon_key
        self._timeout = timeout_s
        self._transport = transport
        self._ttl = cache_ttl_s
        self._cache: dict[str, tuple[float, TerraFertilUser | None]] = {}

    def _headers(self, token: str) -> dict[str, str]:
        return {"apikey": self._key, "Authorization": f"Bearer {token}"}

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(timeout=self._timeout, transport=self._transport)

    async def get_user(self, token: str) -> TerraFertilUser | None:
        """Membro dono do token, ou None se o token é inválido/expirado."""
        digest = hashlib.sha256(token.encode()).hexdigest()
        now = time.monotonic()
        hit = self._cache.get(digest)
        if hit and hit[0] > now:
            return hit[1]
        try:
            async with self._client() as client:
                res = await client.get(f"{self._base}/auth/v1/user", headers=self._headers(token))
        except httpx.HTTPError as exc:
            raise TerraFertilUnavailable from exc
        if res.status_code in (401, 403):
            user = None
        elif res.status_code != 200:
            raise TerraFertilUnavailable(f"auth/v1/user {res.status_code}")
        else:
            body = res.json()
            try:
                user = TerraFertilUser(id=UUID(str(body["id"])), email=body.get("email"))
            except (KeyError, ValueError, TypeError):
                user = None
        if len(self._cache) > 2048:
            self._cache.clear()
        self._cache[digest] = (now + self._ttl, user)
        return user

    async def membership(self, token: str) -> Membership:
        try:
            async with self._client() as client:
                res = await client.post(
                    f"{self._base}/rest/v1/rpc/caminhia_membership", headers=self._headers(token), json={}
                )
        except httpx.HTTPError as exc:
            raise TerraFertilUnavailable from exc
        if res.status_code != 200:
            raise TerraFertilUnavailable(f"rpc caminhia_membership {res.status_code}")
        rows = res.json()
        if not isinstance(rows, list) or not rows:
            return NOT_MEMBER
        plan = rows[0].get("plan") or "comunidade"
        if plan not in _PLANS:
            log.warning("plano desconhecido na Terra Fértil; tratado como comunidade")
            plan = "comunidade"
        # quem está na base da Terra Fértil é membro: comunidade é o plano gratuito
        return Membership(active=True, plan=plan)
