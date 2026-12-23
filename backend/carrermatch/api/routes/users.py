"""Direitos do titular (LGPD art. 18): acesso/portabilidade e exclusão definitiva.

- GET /users/me/data → exportação JSON de tudo o que existe sobre o usuário.
- GET /users/me/membership → plano Terra Fértil de quem está logado (corte de acesso no backend).
- DELETE /users/me  → hard delete em todas as tabelas + revogação no Supabase Auth.
  Com a Terra Fértil como provedor de identidade, a conta de login é da Terra Fértil: o caminh.ia
  apaga só os próprios dados e não revoga o login do membro na rede.
  Hard delete, não soft delete: o dado deixa de existir (seg. v2 §3.3).
  A trilha de auditoria registra só contagens, nunca quem foi excluído.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse

from carrermatch.api.auth import AuthUser, get_terra_fertil, require_auth
from carrermatch.api.deps import AppServices, get_services
from carrermatch.api.rate_limit import rate_limit
from carrermatch.integrations.terra_fertil import NOT_MEMBER, TerraFertilClient, TerraFertilUnavailable

log = logging.getLogger("carrermatch.users")
router = APIRouter(prefix="/users", tags=["conta (LGPD)"])


def _accounts(services: AppServices):
    if services.accounts is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Serviço temporariamente indisponível.")
    return services.accounts


@router.get("/me/membership")
async def my_membership(
    user: AuthUser = Depends(require_auth),
    terra_fertil: TerraFertilClient | None = Depends(get_terra_fertil),
) -> dict:
    if terra_fertil is None:
        membership = NOT_MEMBER
    else:
        try:
            membership = await terra_fertil.membership(user.token)
        except TerraFertilUnavailable:
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE, detail="Serviço temporariamente indisponível."
            ) from None
    return {"active": membership.active, "plan": membership.plan}


@router.get("/me/data", dependencies=[Depends(rate_limit("account"))])
async def export_my_data(
    user: AuthUser = Depends(require_auth),
    services: AppServices = Depends(get_services),
) -> JSONResponse:
    accounts = _accounts(services)
    data = await accounts.export_user_data(user.id)
    if data is None:
        # login feito, mas nada salvo: a resposta honesta é "não guardamos nada seu"
        data = {"conta": None, "experiencias": [], "recomendacoes": [], "mentorias": [], "eventos": []}
    data["navegador"] = await services.navigator_store.export(user.id) if services.navigator_store else []
    await accounts.audit("data_exported", {"vazio": data["conta"] is None})
    return JSONResponse(
        jsonable_encoder(data),
        headers={"Content-Disposition": 'attachment; filename="caminhia-meus-dados.json"'},
    )


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(rate_limit("account"))])
async def delete_my_account(
    user: AuthUser = Depends(require_auth),
    services: AppServices = Depends(get_services),
    terra_fertil: TerraFertilClient | None = Depends(get_terra_fertil),
) -> Response:
    accounts = _accounts(services)
    counts = await accounts.delete_user(user.id)   # transação + auditoria 'account_deleted'
    if terra_fertil is not None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)   # login é da Terra Fértil: não revogamos
    revoked = await services.auth_admin.delete_user(user.id)
    if not revoked:
        # dados já apagados; a pendência fica registrada para reprocessar a revogação
        await accounts.audit("auth_revocation_failed", {"havia_dados": counts is not None})
        log.error("exclusão concluída no banco, mas revogação no Supabase Auth falhou")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
