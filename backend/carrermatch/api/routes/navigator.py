"""Navegador de carreira (aba premium).

POST /navigator/routes → as 3 rotas (rápida, equilibrada, profunda) de "você hoje" até um caminho.
Qualquer pessoa recebe origem, destino e as primeiras etapas; o resto da rota só vai no corpo da
resposta para quem tem plano semente, grão ou especialista na Terra Fértil (corte no backend, D1).
As experiências nunca são guardadas pelo navegador: a rota é recalculada no servidor e só o
snapshot das etapas é salvo.

Rota salva (D6–D9), sempre da pessoa logada:
  POST /navigator/me                    salvar a rota escolhida (premium; arquiva a anterior)
  GET  /navigator/me                    rota ativa + progresso e nível (também lido pelo Repertório)
  POST /navigator/me/steps/{step_key}   marcar/desmarcar etapa (premium)
  POST /navigator/me/share              ligar/desligar o link público (premium)
  GET  /navigator/shared/{code}         link público só-leitura, sem notas pessoais
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, status

from carrermatch.api.auth import AuthUser, get_current_user, get_terra_fertil, require_auth
from carrermatch.api.deps import AppServices, get_services
from carrermatch.api.rate_limit import rate_limit
from carrermatch.api.schemas.navigator_schema import (
    NavigatorRequest,
    NavigatorResponse,
    NavigatorRouteOut,
    NavigatorSaveRequest,
    NavigatorStepOut,
    SavedRouteOut,
    SavedStepOut,
    ShareUpdate,
    StepUpdate,
)
from carrermatch.integrations.terra_fertil import TerraFertilClient, TerraFertilUnavailable
from carrermatch.recommender.engines.navigator import NavigatorEngine, NavigatorRoute, Pace, level
from carrermatch.recommender.engines.vectors import user_vector
from carrermatch.recommender.repositories.navigator_repo import NavigatorStore, SavedRoute, UnknownStepError

router = APIRouter(prefix="/navigator", tags=["navegador"])

PREMIUM_PLANS = frozenset({"semente", "grao", "especialista"})
PREVIEW_STEPS = 2
PACE_LABELS = {Pace.FAST: "rota rápida", Pace.BALANCED: "rota equilibrada", Pace.DEEP: "rota profunda"}
PREMIUM_ONLY = "O navegador completo é dos planos semente, grão e especialista da Terra Fértil."
NO_ROUTE = "Você ainda não salvou uma rota no navegador."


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


def _store(services: AppServices) -> NavigatorStore:
    if services.navigator_store is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Serviço temporariamente indisponível.")
    return services.navigator_store


async def require_premium(
    user: AuthUser = Depends(require_auth),
    terra_fertil: TerraFertilClient | None = Depends(get_terra_fertil),
) -> AuthUser:
    if not await has_premium(user, terra_fertil):
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail=PREMIUM_ONLY)
    return user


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


def saved_out(saved: SavedRoute, nav: NavigatorEngine, names: dict[int, str], private: bool = True) -> SavedRouteOut:
    role = nav.role(saved.role_id)
    pace = Pace(saved.pace)
    total = len(saved.steps)
    done = sum(1 for s in saved.steps if s["key"] in saved.progress)
    weeks = sum(int(s["weeks"]) for s in saved.steps)
    steps = []
    for s in saved.steps:
        prog = saved.progress.get(s["key"])
        steps.append(SavedStepOut(
            key=s["key"], kind=s["kind"], title=s["title"], detail=s["detail"],
            skills=[names.get(i, "") for i in s["skill_ids"]], weeks=s["weeks"],
            done=prog is not None,
            done_at=prog.done_at if prog else None,
            evidence=prog.evidence if prog and private else None,
        ))
    return SavedRouteOut(
        target_slug=role.slug if role else "",
        target_title=role.title if role else "",
        pace=pace.value,
        label=PACE_LABELS[pace],
        hours_per_week=saved.hours_per_week,
        months=max(1, round(weeks / 4.345)),
        weeks=weeks,
        total_steps=total,
        done_steps=done,
        progress=round(100 * done / total) if total else 0,
        level=level(done, total),
        next_steps=[s.title for s in steps if not s.done][:2],
        steps=steps,
        share_code=saved.share_code if private else None,
        created_at=saved.created_at,
    )


def _names(services: AppServices) -> dict[int, str]:
    return services.pipeline.skill_names if services.pipeline else {}


@router.post("/me", response_model=SavedRouteOut, dependencies=[Depends(rate_limit("navigator"))])
async def save_route(
    body: NavigatorSaveRequest,
    services: AppServices = Depends(get_services),
    user: AuthUser = Depends(require_premium),
) -> SavedRouteOut:
    nav, store = _navigator(services), _store(services)
    assert services.pipeline is not None
    target = nav.role_by_slug(body.role_slug)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Caminho não encontrado.")
    profile = services.pipeline.build_profile(body.experiences)
    route = nav.route(target, user_vector(profile), Pace(body.pace), body.hours_per_week)
    saved = await store.save_route(user.id, route)
    return saved_out(saved, nav, _names(services))


@router.get("/me", response_model=SavedRouteOut)
async def my_route(
    services: AppServices = Depends(get_services),
    user: AuthUser = Depends(require_auth),
) -> SavedRouteOut:
    saved = await _store(services).active_route(user.id)
    if saved is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=NO_ROUTE)
    return saved_out(saved, _navigator(services), _names(services))


@router.post("/me/steps/{step_key}", response_model=SavedRouteOut)
async def update_step(
    body: StepUpdate,
    step_key: str = Path(min_length=1, max_length=80, pattern=r"^[a-z0-9_:-]+$"),
    services: AppServices = Depends(get_services),
    user: AuthUser = Depends(require_premium),
) -> SavedRouteOut:
    try:
        saved = await _store(services).set_step(user.id, step_key, body.done, body.evidence if body.done else None)
    except UnknownStepError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Etapa não encontrada na sua rota.") from None
    if saved is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=NO_ROUTE)
    return saved_out(saved, _navigator(services), _names(services))


@router.post("/me/share", response_model=SavedRouteOut)
async def update_share(
    body: ShareUpdate,
    services: AppServices = Depends(get_services),
    user: AuthUser = Depends(require_premium),
) -> SavedRouteOut:
    saved = await _store(services).set_share(user.id, body.enabled)
    if saved is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=NO_ROUTE)
    return saved_out(saved, _navigator(services), _names(services))


@router.get("/shared/{code}", response_model=SavedRouteOut, dependencies=[Depends(rate_limit("navigator"))])
async def shared_route(
    code: str = Path(min_length=16, max_length=32, pattern=r"^[A-Za-z0-9_-]+$"),
    services: AppServices = Depends(get_services),
) -> SavedRouteOut:
    saved = await _store(services).shared_route(code)
    if saved is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Rota não encontrada.")
    return saved_out(saved, _navigator(services), _names(services), private=False)
