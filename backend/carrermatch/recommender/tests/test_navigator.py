import pytest

from carrermatch.db.seeds.loader import seed_repository
from carrermatch.recommender.engines.hybrid import HybridPipeline
from carrermatch.recommender.engines.navigator import (
    GAP_THRESHOLD,
    NavigatorEngine,
    Pace,
    StepKind,
    level,
)
from carrermatch.recommender.engines.vectors import user_vector
from carrermatch.recommender.models.domain import CareerTransition, Role, RoleSkill, Skill
from carrermatch.recommender.tests.personas import EDUCADORA_COMUNITARIA, SAMUEL_MEDINA


@pytest.fixture(scope="module")
async def seeded():
    repo = seed_repository()
    pipeline = await HybridPipeline.from_repository(repo)
    nav = NavigatorEngine(await repo.list_roles(), await repo.list_skills(), await repo.list_transitions())
    return pipeline, nav


def _tiny() -> tuple[NavigatorEngine, Role, Role]:
    skills = [Skill(i, f"s{i}", f"Skill {i}", "technical" if i % 2 else "human") for i in range(1, 7)]
    origin = Role(1, "origem", "Origem", 1, "estavel", skills=(RoleSkill(1, 1.0), RoleSkill(2, 0.8)))
    target = Role(2, "destino", "Destino", 1, "estavel",
                  skills=(RoleSkill(1, 1.0), RoleSkill(3, 0.9), RoleSkill(4, 0.7), RoleSkill(5, 0.6), RoleSkill(6, 0.5)))
    t = CareerTransition(1, 2, observed_count=50, confidence=0.8, avg_years=4)
    return NavigatorEngine([origin, target], skills, [t]), origin, target


def test_level_steps_every_20_percent():
    assert [level(d, 10) for d in (0, 1, 2, 4, 6, 8, 10)] == [1, 1, 2, 3, 4, 5, 5]
    assert level(0, 0) == 1


def test_met_and_gap_skills_partition_role():
    nav, _, target = _tiny()
    route = nav.route(target, {1: 1.0, 2: 0.9})
    assert route.met_skill_ids == (1,)
    assert set(route.gap_skill_ids) == {3, 4, 5, 6}


def test_paces_grow_in_steps_and_time():
    nav, _, target = _tiny()
    routes = nav.routes(target, {1: 1.0, 2: 0.9})
    fast, balanced, deep = routes[Pace.FAST], routes[Pace.BALANCED], routes[Pace.DEEP]
    gap_steps = lambda r: [s for s in r.steps if s.kind in (StepKind.TRILHA, StepKind.COMPETENCIA)]  # noqa: E731
    assert len(gap_steps(fast)) == 2 and len(gap_steps(balanced)) == 4 and len(gap_steps(deep)) == 4
    assert fast.total_weeks < balanced.total_weeks < deep.total_weeks


def test_biggest_gaps_come_first_and_kind_follows_category():
    nav, _, target = _tiny()
    route = nav.route(target, {1: 1.0}, Pace.FAST)
    gap_steps = [s for s in route.steps if s.skill_ids and len(s.skill_ids) == 1]
    assert [s.skill_ids[0] for s in gap_steps] == [3, 4]
    assert gap_steps[0].kind is StepKind.TRILHA and gap_steps[1].kind is StepKind.COMPETENCIA


def test_route_always_has_griot_and_ends_with_opportunity():
    nav, _, target = _tiny()
    for have in ({}, {sid: 1.0 for sid in range(1, 7)}):
        route = nav.route(target, have)
        kinds = [s.kind for s in route.steps]
        assert StepKind.GRIOT in kinds
        assert kinds[-1] is StepKind.OPORTUNIDADE


def test_bridge_only_when_person_resembles_origin():
    nav, origin, target = _tiny()
    assert nav.route(target, {1: 1.0, 2: 0.8}).bridge_role_id == origin.id
    assert nav.route(target, {}).bridge_role_id is None
    assert nav.route(target, {1: 1.0, 2: 0.8}, Pace.FAST).bridge_role_id is None


def test_step_keys_stable_and_unique():
    nav, _, target = _tiny()
    a = nav.route(target, {1: 0.5}, Pace.DEEP)
    b = nav.route(target, {1: 0.5}, Pace.DEEP)
    assert [s.key for s in a.steps] == [s.key for s in b.steps]
    assert len({s.key for s in a.steps}) == len(a.steps)


def test_more_hours_per_week_shortens_route():
    nav, _, target = _tiny()
    assert nav.route(target, {}, hours_per_week=20).total_weeks < nav.route(target, {}, hours_per_week=5).total_weeks
    with pytest.raises(ValueError):
        nav.route(target, {}, hours_per_week=7)


def test_gap_threshold_counts_near_mastery_as_met():
    nav, _, target = _tiny()
    route = nav.route(target, {3: 0.9 - GAP_THRESHOLD + 0.01})
    assert 3 in route.met_skill_ids


@pytest.mark.parametrize("persona", [SAMUEL_MEDINA, EDUCADORA_COMUNITARIA])
async def test_seed_routes_for_recommended_paths(seeded, persona):
    pipeline, nav = seeded
    profile = pipeline.enrich(pipeline.build_profile(persona))
    vec = user_vector(profile)
    for path in pipeline.recommend(profile)[:3]:
        for route in nav.routes(path.role, vec).values():
            assert route.steps and route.total_months >= 1
            assert set(route.met_skill_ids).isdisjoint(route.gap_skill_ids)
            assert set(route.met_skill_ids) | set(route.gap_skill_ids) == {rs.skill_id for rs in path.role.skills}


def test_hard_skills_go_to_bho_tracks_and_soft_skills_to_desenvolva():
    from carrermatch.recommender.engines.navigator import TRACKS_URL, track_for

    def sk(slug, cat):
        return Skill(1, slug, slug, cat)

    assert track_for(sk("analise_dados", "technical")) == "tecnologia"
    assert track_for(sk("idiomas", "human")) == "línguas"
    assert track_for(sk("marketing_digital", "business")) == "comunicação"
    assert track_for(sk("gestao_pessoas", "business")) == "lideranças"
    assert track_for(sk("financas", "business")) == "negócio e criativos"
    assert track_for(sk("comunicacao", "human")) is None   # soft skill: "desenvolva"
    nav, _, target = _tiny()
    route = nav.route(target, {1: 1.0}, Pace.DEEP)
    for s in route.steps:
        if s.kind is StepKind.TRILHA:
            name = s.title.removeprefix("módulo ")
            assert s.url == TRACKS_URL and s.track
            assert s.detail == f"acesse o módulo {name} na trilha: {s.track}"
        if s.kind is StepKind.COMPETENCIA:
            assert s.title.startswith("desenvolva") and s.url is None
        if s.kind is StepKind.COMUNIDADE:
            assert "comunidade: bho" in s.title
