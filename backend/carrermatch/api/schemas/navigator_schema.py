"""Contratos HTTP do Navegador de carreira."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from carrermatch.api.schemas.recommendation_schema import clean_experiences
from carrermatch.recommender.engines.navigator import DEFAULT_HOURS_PER_WEEK

PaceName = Literal["rapida", "equilibrada", "profunda"]
StepKindName = Literal["competencia", "trilha", "griot", "comunidade", "oportunidade", "marco"]
Access = Literal["completo", "previa"]


class NavigatorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9_]+$")
    experiences: list[str]
    hours_per_week: Literal[5, 10, 20] = DEFAULT_HOURS_PER_WEEK

    @field_validator("experiences")
    @classmethod
    def _clean(cls, values: list[str]) -> list[str]:
        return clean_experiences(values)


class NavigatorStepOut(BaseModel):
    key: str
    kind: StepKindName
    title: str
    detail: str
    skills: list[str]
    weeks: int


class NavigatorRouteOut(BaseModel):
    pace: PaceName
    label: str
    months: int
    weeks: int
    total_steps: int
    steps: list[NavigatorStepOut]
    locked_steps: int = Field(description="etapas escondidas para quem não tem plano semente, grão ou especialista")
    bridge_role: str | None


class NavigatorResponse(BaseModel):
    access: Access
    target_slug: str
    target_title: str
    met_skills: list[str]
    gap_skills: list[str]
    hours_per_week: int
    routes: list[NavigatorRouteOut] = Field(min_length=3, max_length=3)
