"""Navegador de carreira (aba premium).

POST /navigator/routes → as 3 rotas (rápida, equilibrada, profunda) de "você hoje" até um caminho.
Qualquer pessoa recebe origem, destino e as primeiras etapas; o resto da rota só vai no corpo da
resposta para quem tem plano semente, grão ou especialista na Terra Fértil (corte no backend, D1).
As experiências não são guardadas por esta rota.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from carrermatch.api.auth import AuthUser, get_current_user, get_terra_fertil
from carrermatch.api.deps import AppServices, get_services
from carrermatch.api.rate_limit import rate_limit
from carrermatch.api.schemas.navigator_schema import (
    NavigatorRequest,
    NavigatorResponse,
    NavigatorRouteOut,
    NavigatorStepOut,
)
from carrermatch.integrations.terra_fertil import TerraFertilClient, TerraFertilUnavailable
from carrermatch.recommender.engines.navigator import NavigatorEngine, NavigatorRoute, Pace
from carrermatch.recommender.engines.vectors import user_vector

router = APIRouter(prefix="/navigator", tags=["navegador"])

PREMIUM_PLANS = frozenset({"semente", "grao", "especialista"})
PREVIEW_STEPS = 2
PACE_LABELS = {Pace.FAST: "rota rápida", Pace.BALANCED: "rota equilibrada", Pace.DEEP: "rota profunda"}


async def has_premium(user: AuthUser | None, terra_fertil: TerraFertilClient | None) -> bool:
    if user is None or terra_fertil is None:
        return False
    try:
        membership = await terra_fertil.membership(user.token)
    except TerraFertilUnavailable:
        return False   # sem confirmação do plano, mostra a prévia (nunca libera por falha)
    return membership.active and membership.plan in PREMIUM_PLANS


def _navigator(services: AppServices) -> NavigatorEngine:
    if services.navigator is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Serviço temporariamente indisponível.")
    return services.navigator


def route_out(route: NavigatorRoute, nav: NavigatorEngine, names: dict[int, str], full: bool) -> NavigatorRouteOut:
    visible = route.steps if full else route.steps[:PREVIEW_STEPS]
    bridge = nav.role(route.bridge_role_id) if route.bridge_role_id else None
    return NavigatorRouteOut(
        pace=route.pace.value,
        label=PACE_LABELS[route.pace],
        months=route.total_months,
        weeks=route.total_weeks,
        total_steps=len(route.steps),
        steps=[
            NavigatorStepOut(
                key=s.key, kind=s.kind.value, title=s.title, detail=s.detail,
                skills=[names.get(i, "") for i in s.skill_ids], weeks=s.weeks,
            )
            for s in visible
        ],
        locked_steps=len(route.steps) - len(visible),
        bridge_role=bridge.title if bridge and full else None,
    )


@router.post("/routes", response_model=NavigatorResponse, dependencies=[Depends(rate_limit("navigator"))])
async def plan_routes(
    body: NavigatorRequest,
    services: AppServices = Depends(get_services),
    user: AuthUser | None = Depends(get_current_user),
    terra_fertil: TerraFertilClient | None = Depends(get_terra_fertil),
) -> NavigatorResponse:
    nav = _navigator(services)
    pipeline = services.pipeline
    assert pipeline is not None
    target = nav.role_by_slug(body.role_slug)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Caminho não encontrado.")

    profile = pipeline.build_profile(body.experiences)
    routes = nav.routes(target, user_vector(profile), body.hours_per_week)
    full = await has_premium(user, terra_fertil)
    names = pipeline.skill_names
    any_route = routes[Pace.BALANCED]
    return NavigatorResponse(
        access="completo" if full else "previa",
        target_slug=target.slug,
        target_title=target.title,
        met_skills=[names.get(i, "") for i in any_route.met_skill_ids],
        gap_skills=[names.get(i, "") for i in any_route.gap_skill_ids],
        hours_per_week=body.hours_per_week,
        routes=[route_out(routes[p], nav, names, full) for p in Pace],
    )
