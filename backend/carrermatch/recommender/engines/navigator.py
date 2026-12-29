"""Navegador de carreira: traça a rota de "você hoje" até um caminho escolhido.

Determinístico e sem I/O, como os demais engines. A origem são as habilidades detectadas
nas experiências (vetor do usuário); o destino é um cargo do catálogo. Cada lacuna de
habilidade do cargo vira uma etapa (ideia do teste CareerPath AI); o ritmo decide quantas
lacunas entram e quanto aprofundar (as 3 rotas do teste Career Path Navigator).

ADR-02 vale aqui também: o texto rico de cada etapa pode ser escrito pela Claude depois,
mas QUAIS etapas existem e em que ordem é decisão deste engine.
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum

from carrermatch.recommender.models.domain import CareerTransition, Role, Skill
from carrermatch.recommender.repositories.recommender_repo import RecommenderRepository

# lacuna = importância do cargo − domínio da pessoa; abaixo disso a habilidade conta como atendida
GAP_THRESHOLD = 0.2
# horas de estudo/prática para fechar uma lacuna cheia (gap 1.0) no ritmo equilibrado
HOURS_PER_FULL_GAP = 160
HOURS_FIXED = {"comunidade": 4, "griot": 12, "oportunidade": 40, "marco": 0}
HOURS_PER_WEEK = (5, 10, 20)
DEFAULT_HOURS_PER_WEEK = 10
# soft e power skills (categoria "human") viram "desenvolva …"; hard skills viram um módulo de uma das
# trilhas da comunidade: bho (Gregory, 29/12/2026). Idiomas é hard skill (trilha línguas).
TRACKS_URL = "https://terrafertil.bho.digital/conteudos"
TRACK_TECNOLOGIA, TRACK_COMUNICACAO, TRACK_LINGUAS = "tecnologia", "comunicação", "línguas"
TRACK_NEGOCIO, TRACK_LIDERANCAS = "negócio e criativos", "lideranças"
TRACK_BY_SLUG: dict[str, str] = {
    "idiomas": TRACK_LINGUAS,
    "seo": TRACK_COMUNICACAO,
    "marketing_conteudo": TRACK_COMUNICACAO,
    "marketing_digital": TRACK_COMUNICACAO,
    "branding": TRACK_COMUNICACAO,
    "comunidade_online": TRACK_COMUNICACAO,
    "storytelling": TRACK_COMUNICACAO,
    "escrita": TRACK_COMUNICACAO,
    "audiovisual": TRACK_COMUNICACAO,
    "ux_design": TRACK_TECNOLOGIA,
    "tecnologia_saude": TRACK_TECNOLOGIA,
    "gestao_pessoas": TRACK_LIDERANCAS,
    "recrutamento": TRACK_LIDERANCAS,
}
TRACK_BY_CATEGORY = {"technical": TRACK_TECNOLOGIA, "business": TRACK_NEGOCIO, "creative": TRACK_NEGOCIO,
                     "domain": TRACK_NEGOCIO}
SOFT_CATEGORY = "human"
COMMUNITY = "comunidade: bho"


def track_for(skill: Skill) -> str | None:
    """Trilha da comunidade: bho para uma hard skill; None = soft/power skill."""
    if skill.slug in TRACK_BY_SLUG:
        return TRACK_BY_SLUG[skill.slug]
    if skill.category == SOFT_CATEGORY:
        return None
    return TRACK_BY_CATEGORY.get(skill.category, TRACK_NEGOCIO)
BRIDGE_MIN_AFFINITY = 0.35
BRIDGE_MIN_YEARS = 3


class Pace(StrEnum):
    FAST = "rapida"
    BALANCED = "equilibrada"
    DEEP = "profunda"


@dataclass(frozen=True, slots=True)
class PaceRule:
    max_gaps: int | None   # None = todas
    depth: float           # multiplica as horas por lacuna
    community: bool
    bridge: bool


PACE_RULES: dict[Pace, PaceRule] = {
    Pace.FAST: PaceRule(max_gaps=2, depth=0.6, community=False, bridge=False),
    Pace.BALANCED: PaceRule(max_gaps=4, depth=1.0, community=True, bridge=True),
    Pace.DEEP: PaceRule(max_gaps=None, depth=1.5, community=True, bridge=True),
}


class StepKind(StrEnum):
    COMPETENCIA = "competencia"
    TRILHA = "trilha"
    GRIOT = "griot"
    COMUNIDADE = "comunidade"
    OPORTUNIDADE = "oportunidade"
    MARCO = "marco"   # cargo ponte do grafo de transições


@dataclass(frozen=True, slots=True)
class NavigatorStep:
    key: str                     # estável entre recálculos: usado para guardar o progresso
    kind: StepKind
    title: str
    detail: str
    skill_ids: tuple[int, ...]
    hours: int
    weeks: int
    track: str | None = None   # trilha da comunidade: bho (só etapas de trilha)
    url: str | None = None


@dataclass(frozen=True, slots=True)
class NavigatorRoute:
    pace: Pace
    target_role_id: int
    steps: tuple[NavigatorStep, ...]
    met_skill_ids: tuple[int, ...]
    gap_skill_ids: tuple[int, ...]
    bridge_role_id: int | None
    hours_per_week: int

    @property
    def total_weeks(self) -> int:
        return sum(s.weeks for s in self.steps)

    @property
    def total_months(self) -> int:
        return max(1, round(self.total_weeks / 4.345))


def level(done: int, total: int) -> int:
    """Nível 1–5: sobe a cada 20% de etapas feitas."""
    if total <= 0:
        return 1
    return min(5, math.floor(100 * done / total / 20) + 1)


def mastery(user_vec: Mapping[int, float]) -> dict[int, float]:
    """Vetor do usuário (somas de pesos) comprimido para domínio em [0, 1]."""
    return {sid: min(1.0, w) for sid, w in user_vec.items() if w > 0}


class NavigatorEngine:
    def __init__(
        self,
        roles: Sequence[Role],
        skills: Sequence[Skill],
        transitions: Sequence[CareerTransition],
    ) -> None:
        self._roles = {r.id: r for r in roles}
        self._by_slug = {r.slug: r for r in roles}
        self._skills = {s.id: s for s in skills}
        self._into: dict[int, list[CareerTransition]] = {}
        for t in transitions:
            self._into.setdefault(t.to_role_id, []).append(t)

    def role(self, role_id: int) -> Role | None:
        return self._roles.get(role_id)

    def role_by_slug(self, slug: str) -> Role | None:
        return self._by_slug.get(slug)

    @classmethod
    async def from_repository(cls, repo: RecommenderRepository) -> NavigatorEngine:
        return cls(await repo.list_roles(), await repo.list_skills(), await repo.list_transitions())

    # ------------------------------------------------------------------ análise
    def gaps(self, target: Role, have: Mapping[int, float]) -> tuple[list[tuple[int, float]], list[int]]:
        """(lacunas ordenadas por importância × tamanho, habilidades atendidas)."""
        gaps: list[tuple[int, float, float]] = []
        met: list[int] = []
        for rs in sorted(target.skills, key=lambda r: -r.importance):
            gap = rs.importance - have.get(rs.skill_id, 0.0)
            if gap > GAP_THRESHOLD:
                gaps.append((rs.skill_id, gap, rs.importance))
            else:
                met.append(rs.skill_id)
        gaps.sort(key=lambda g: (-(g[1] * g[2]), g[0]))
        return [(sid, gap) for sid, gap, _ in gaps], met

    def bridge(self, target: Role, have: Mapping[int, float]) -> Role | None:
        """Cargo de onde mais gente chega ao destino e que já se parece com a pessoa."""
        best: tuple[float, Role] | None = None
        for t in self._into.get(target.id, ()):
            origin = self._roles.get(t.from_role_id)
            if origin is None or (t.avg_years or 0) < BRIDGE_MIN_YEARS:
                continue
            total = sum(rs.importance for rs in origin.skills) or 1.0
            affinity = sum(min(have.get(rs.skill_id, 0.0), rs.importance) for rs in origin.skills) / total
            if affinity < BRIDGE_MIN_AFFINITY:
                continue
            score = affinity * t.confidence
            if best is None or score > best[0] or (score == best[0] and origin.id < best[1].id):
                best = (score, origin)
        return best[1] if best else None

    # ------------------------------------------------------------------ rota
    def route(
        self,
        target: Role,
        user_vec: Mapping[int, float],
        pace: Pace = Pace.BALANCED,
        hours_per_week: int = DEFAULT_HOURS_PER_WEEK,
    ) -> NavigatorRoute:
        if hours_per_week not in HOURS_PER_WEEK:
            raise ValueError(f"horas por semana deve ser uma de {HOURS_PER_WEEK}")
        rule = PACE_RULES[pace]
        have = mastery(user_vec)
        all_gaps, met = self.gaps(target, have)
        chosen = all_gaps if rule.max_gaps is None else all_gaps[: rule.max_gaps]

        def weeks(hours: int) -> int:
            return max(1, math.ceil(hours / hours_per_week)) if hours else 0

        steps: list[NavigatorStep] = []

        def add(key: str, kind: StepKind, title: str, detail: str, skill_ids: tuple[int, ...], hours: int,
                track: str | None = None) -> None:
            steps.append(NavigatorStep(key, kind, title, detail, skill_ids, hours, weeks(hours),
                                       track, TRACKS_URL if track else None))

        if rule.community:
            add(
                "comunidade:bho",
                StepKind.COMUNIDADE,
                f"encontre quem já é {target.title.lower()} na {COMMUNITY}",
                f"apresente-se na {COMMUNITY}, conte o caminho que você escolheu e peça indicações.",
                (),
                HOURS_FIXED["comunidade"],
            )

        half = math.ceil(len(chosen) / 2)
        for i, (sid, gap) in enumerate(chosen):
            skill = self._skills.get(sid)
            name = skill.name if skill else f"habilidade {sid}"
            hours = max(8, round(HOURS_PER_FULL_GAP * gap * rule.depth))
            track = track_for(skill) if skill is not None else None
            if skill is not None and track is not None:
                add(f"trilha:{skill.slug}", StepKind.TRILHA, f"módulo {name.lower()}",
                    f"acesse o módulo {name.lower()} na trilha: {track}", (sid,), hours, track)
            else:
                slug = skill.slug if skill else str(sid)
                add(f"competencia:{slug}", StepKind.COMPETENCIA, f"desenvolva {name.lower()}",
                    f"pratique {name.lower()} em situações reais e registre o que aprendeu.", (sid,), hours)
            if i + 1 == half:
                add("griot:mentoria", StepKind.GRIOT, "converse com um griot",
                    f"uma mentoria com quem já fez a transição para {target.title.lower()}.",
                    tuple(s for s, _ in chosen), HOURS_FIXED["griot"])

        if not chosen:   # nada a fechar: ainda vale a mentoria antes da oportunidade
            add("griot:mentoria", StepKind.GRIOT, "converse com um griot",
                f"valide com quem já é {target.title.lower()} como apresentar o que você já tem.",
                (), HOURS_FIXED["griot"])

        bridge = self.bridge(target, have) if rule.bridge else None
        if bridge is not None:
            add(f"marco:{bridge.slug}", StepKind.MARCO, f"passe por {bridge.title.lower()}",
                f"muita gente chega a {target.title.lower()} vindo de {bridge.title.lower()}.",
                (), HOURS_FIXED["marco"])

        add(f"oportunidade:{target.slug}", StepKind.OPORTUNIDADE, f"projeto prático como {target.title.lower()}",
            "monte um projeto ou candidate-se a uma vaga que mostre as habilidades da rota.",
            tuple(s for s, _ in chosen), HOURS_FIXED["oportunidade"])

        return NavigatorRoute(
            pace=pace,
            target_role_id=target.id,
            steps=tuple(steps),
            met_skill_ids=tuple(met),
            gap_skill_ids=tuple(s for s, _ in all_gaps),
            bridge_role_id=bridge.id if bridge else None,
            hours_per_week=hours_per_week,
        )

    def routes(
        self, target: Role, user_vec: Mapping[int, float], hours_per_week: int = DEFAULT_HOURS_PER_WEEK
    ) -> dict[Pace, NavigatorRoute]:
        return {p: self.route(target, user_vec, p, hours_per_week) for p in Pace}
