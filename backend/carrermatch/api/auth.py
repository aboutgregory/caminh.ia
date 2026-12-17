"""Autenticação — validação local de JWT emitido pelo Supabase Auth.

- `get_current_user`: opcional. Sem header → None (beta anônimo, RN-06).
  Header presente mas inválido/expirado → 401 (nunca "rebaixa" para anônimo,
  para não mascarar token adulterado).
- `require_auth`: rotas que exigem login (mentoria, salvamento — RN-07/RN-08).

Algoritmos aceitos são fixos (sem `alg: none`, sem confusão HS/RS):
  - HS256 com SUPABASE_JWT_SECRET (chave legada);
  - ES256/RS256 via JWKS em {SUPABASE_URL}/auth/v1/.well-known/jwks.json
    (chaves assimétricas — padrão dos projetos Supabase novos).
O token só é aceito do header Authorization: Bearer, nunca de query string.

Com TERRA_FERTIL_URL + TERRA_FERTIL_ANON_KEY, o provedor de identidade passa a ser a Terra Fértil
(Supabase do Repertório Digital): o token é validado lá (`/auth/v1/user`). Token recusado → 401;
Terra Fértil fora do ar → 503 (nunca "rebaixa" para anônimo).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from functools import lru_cache
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from carrermatch.config import Settings, get_settings
from carrermatch.integrations.terra_fertil import TerraFertilClient, TerraFertilUnavailable

_bearer = HTTPBearer(auto_error=False)
ASYMMETRIC_ALGS = ("ES256", "RS256")
_UNAUTHORIZED = {"WWW-Authenticate": "Bearer"}


@dataclass(frozen=True, slots=True)
class AuthUser:
    id: UUID
    email: str | None
    claims: dict
    token: str = field(default="", repr=False, compare=False)   # repassado à Terra Fértil (plano)


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=3600)


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail=detail, headers=_UNAUTHORIZED)


def decode_token(token: str, settings: Settings) -> AuthUser:
    try:
        alg = jwt.get_unverified_header(token).get("alg")
    except jwt.InvalidTokenError:
        raise _unauthorized("Token inválido.") from None

    options = {"require": ["exp", "sub", "aud"]}
    try:
        if alg == "HS256":
            if settings.supabase_jwt_secret is None:
                raise _unauthorized("Autenticação indisponível.")
            claims = jwt.decode(
                token,
                settings.supabase_jwt_secret.get_secret_value(),
                algorithms=["HS256"],
                audience=settings.supabase_jwt_audience,
                options=options,
            )
        elif alg in ASYMMETRIC_ALGS:
            if not settings.supabase_url:
                raise _unauthorized("Autenticação indisponível.")
            jwks_url = settings.supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"
            key = _jwks_client(jwks_url).get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token, key, algorithms=list(ASYMMETRIC_ALGS), audience=settings.supabase_jwt_audience, options=options
            )
        else:
            raise _unauthorized("Token inválido.")
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Sessão expirada. Faça login novamente.") from None
    except (jwt.InvalidTokenError, jwt.PyJWKClientError):
        raise _unauthorized("Token inválido.") from None

    try:
        user_id = UUID(claims["sub"])
    except (ValueError, TypeError):
        raise _unauthorized("Token inválido.") from None
    return AuthUser(id=user_id, email=claims.get("email"), claims=claims)


@lru_cache(maxsize=2)
def _terra_fertil(url: str, anon_key: str) -> TerraFertilClient:
    return TerraFertilClient(url, anon_key)


def get_terra_fertil(settings: Settings = Depends(get_settings)) -> TerraFertilClient | None:
    if not settings.terra_fertil_enabled:
        return None
    return _terra_fertil(settings.terra_fertil_url, settings.terra_fertil_anon_key)  # type: ignore[arg-type]


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    settings: Settings = Depends(get_settings),
    terra_fertil: TerraFertilClient | None = Depends(get_terra_fertil),
) -> AuthUser | None:
    if credentials is None:
        return None
    token = credentials.credentials
    if terra_fertil is not None:
        try:
            member = await terra_fertil.get_user(token)
        except TerraFertilUnavailable:
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE, detail="Login temporariamente indisponível."
            ) from None
        if member is None:
            raise _unauthorized("Sessão expirada. Faça login novamente.")
        return AuthUser(id=member.id, email=member.email, claims={}, token=token)
    user = decode_token(token, settings)
    return AuthUser(id=user.id, email=user.email, claims=user.claims, token=token)


async def require_auth(user: AuthUser | None = Depends(get_current_user)) -> AuthUser:
    if user is None:
        raise _unauthorized("Autenticação necessária para esta ação.")
    return user
