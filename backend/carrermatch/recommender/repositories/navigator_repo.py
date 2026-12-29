"""Persistência do Navegador: rota salva (snapshot das etapas) e progresso por etapa.

Chave da pessoa: o id de login (auth_provider_id), como nas demais tabelas de usuário.
Salvar a rota cria a linha em `users` só com esse id, sem e-mail (minimização, LGPD).
"""

from __future__ import annotations

import json
import secrets
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from typing import Any, Protocol
from uuid import UUID, uuid4

import asyncpg

from carrermatch.recommender.engines.navigator import NavigatorRoute


class UnknownStepError(Exception):
    """A etapa não existe na rota salva."""


@dataclass(frozen=True, slots=True)
class StepProgress:
    done_at: datetime
    evidence: str | None = None


@dataclass(frozen=True, slots=True)
class SavedRoute:
    id: UUID
    role_id: int
    pace: str
    hours_per_week: int
    steps: tuple[dict[str, Any], ...]          # key, kind, title, detail, skill_ids, weeks
    progress: dict[str, StepProgress] = field(default_factory=dict)
    share_code: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    @property
    def step_keys(self) -> set[str]:
        return {s["key"] for s in self.steps}


def snapshot(route: NavigatorRoute) -> list[dict[str, Any]]:
    return [
        {"key": s.key, "kind": s.kind.value, "title": s.title, "detail": s.detail,
         "skill_ids": list(s.skill_ids), "weeks": s.weeks, "track": s.track, "url": s.url}
        for s in route.steps
    ]


def new_share_code() -> str:
    return secrets.token_urlsafe(16)   # 22 caracteres, ~128 bits


class NavigatorStore(Protocol):
    async def save_route(self, auth_id: UUID, route: NavigatorRoute) -> SavedRoute: ...

    async def active_route(self, auth_id: UUID) -> SavedRoute | None: ...

    async def set_step(self, auth_id: UUID, step_key: str, done: bool, evidence: str | None) -> SavedRoute | None:
        """None = a pessoa não tem rota ativa. UnknownStepError = etapa fora da rota."""
        ...

    async def set_share(self, auth_id: UUID, enabled: bool) -> SavedRoute | None: ...

    async def shared_route(self, code: str) -> SavedRoute | None: ...

    async def export(self, auth_id: UUID) -> list[dict[str, Any]]: ...


class InMemoryNavigatorStore:
    def __init__(self) -> None:
        self.routes: dict[UUID, list[SavedRoute]] = {}

    def _active(self, auth_id: UUID) -> SavedRoute | None:
        history = self.routes.get(auth_id, [])
        return history[-1] if history else None

    def _put(self, auth_id: UUID, route: SavedRoute) -> SavedRoute:
        self.routes[auth_id][-1] = route
        return route

    async def save_route(self, auth_id: UUID, route: NavigatorRoute) -> SavedRoute:
        saved = SavedRoute(uuid4(), route.target_role_id, route.pace.value, route.hours_per_week, tuple(snapshot(route)))
        self.routes.setdefault(auth_id, []).append(saved)
        return saved

    async def active_route(self, auth_id: UUID) -> SavedRoute | None:
        return self._active(auth_id)

    async def set_step(self, auth_id: UUID, step_key: str, done: bool, evidence: str | None) -> SavedRoute | None:
        route = self._active(auth_id)
        if route is None:
            return None
        if step_key not in route.step_keys:
            raise UnknownStepError
        progress = dict(route.progress)
        if done:
            progress[step_key] = StepProgress(datetime.now(UTC), evidence)
        else:
            progress.pop(step_key, None)
        return self._put(auth_id, replace(route, progress=progress))

    async def set_share(self, auth_id: UUID, enabled: bool) -> SavedRoute | None:
        route = self._active(auth_id)
        if route is None:
            return None
        code = (route.share_code or new_share_code()) if enabled else None
        return self._put(auth_id, replace(route, share_code=code))

    async def shared_route(self, code: str) -> SavedRoute | None:
        for history in self.routes.values():
            if history and history[-1].share_code == code:
                return history[-1]
        return None

    async def export(self, auth_id: UUID) -> list[dict[str, Any]]:
        return [{"rota": r.pace, "etapas": len(r.steps), "feitas": len(r.progress)} for r in self.routes.get(auth_id, [])]


_ROUTE_COLS = "id, role_id, pace, hours_per_week, steps, share_code, created_at"


class PostgresNavigatorStore:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @staticmethod
    async def _load(conn: asyncpg.Connection, row: asyncpg.Record | None) -> SavedRoute | None:
        if row is None:
            return None
        progress_rows = await conn.fetch(
            "SELECT step_key, done_at, evidence FROM navigator_step_progress WHERE route_id = $1", row["id"]
        )
        steps = row["steps"]
        return SavedRoute(
            id=row["id"], role_id=row["role_id"], pace=row["pace"], hours_per_week=row["hours_per_week"],
            steps=tuple(json.loads(steps) if isinstance(steps, str) else steps),
            progress={p["step_key"]: StepProgress(p["done_at"], p["evidence"]) for p in progress_rows},
            share_code=row["share_code"], created_at=row["created_at"],
        )

    @staticmethod
    async def _active_row(conn: asyncpg.Connection, auth_id: UUID, lock: bool = False) -> asyncpg.Record | None:
        return await conn.fetchrow(
            f"""
            SELECT {', '.join('nr.' + c.strip() for c in _ROUTE_COLS.split(','))}
            FROM navigator_routes nr JOIN users u ON u.id = nr.user_id
            WHERE u.auth_provider_id = $1 AND nr.status = 'active'
            {'FOR UPDATE OF nr' if lock else ''}
            """,
            str(auth_id),
        )

    async def save_route(self, auth_id: UUID, route: NavigatorRoute) -> SavedRoute:
        async with self._pool.acquire() as conn, conn.transaction():
            uid = await conn.fetchval(
                """
                INSERT INTO users (auth_provider_id) VALUES ($1)
                ON CONFLICT (auth_provider_id) DO UPDATE SET auth_provider_id = EXCLUDED.auth_provider_id
                RETURNING id
                """,
                str(auth_id),
            )
            await conn.execute(
                "UPDATE navigator_routes SET status = 'archived', share_code = NULL "
                "WHERE user_id = $1 AND status = 'active'",
                uid,
            )
            row = await conn.fetchrow(
                f"""
                INSERT INTO navigator_routes (user_id, role_id, pace, hours_per_week, steps)
                VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING {_ROUTE_COLS}
                """,
                uid, route.target_role_id, route.pace.value, route.hours_per_week, json.dumps(snapshot(route)),
            )
            return await self._load(conn, row)  # type: ignore[return-value]

    async def active_route(self, auth_id: UUID) -> SavedRoute | None:
        async with self._pool.acquire() as conn:
            return await self._load(conn, await self._active_row(conn, auth_id))

    async def set_step(self, auth_id: UUID, step_key: str, done: bool, evidence: str | None) -> SavedRoute | None:
        async with self._pool.acquire() as conn, conn.transaction():
            row = await self._active_row(conn, auth_id, lock=True)
            route = await self._load(conn, row)
            if route is None:
                return None
            if step_key not in route.step_keys:
                raise UnknownStepError
            if done:
                await conn.execute(
                    """
                    INSERT INTO navigator_step_progress (route_id, step_key, evidence) VALUES ($1, $2, $3)
                    ON CONFLICT (route_id, step_key) DO UPDATE SET evidence = EXCLUDED.evidence
                    """,
                    route.id, step_key, evidence,
                )
            else:
                await conn.execute(
                    "DELETE FROM navigator_step_progress WHERE route_id = $1 AND step_key = $2", route.id, step_key
                )
            return await self._load(conn, row)

    async def set_share(self, auth_id: UUID, enabled: bool) -> SavedRoute | None:
        async with self._pool.acquire() as conn, conn.transaction():
            row = await self._active_row(conn, auth_id, lock=True)
            if row is None:
                return None
            code = (row["share_code"] or new_share_code()) if enabled else None
            row = await conn.fetchrow(
                f"UPDATE navigator_routes SET share_code = $2 WHERE id = $1 RETURNING {_ROUTE_COLS}", row["id"], code
            )
            return await self._load(conn, row)

    async def shared_route(self, code: str) -> SavedRoute | None:
        async with self._pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {_ROUTE_COLS} FROM navigator_routes WHERE share_code = $1 AND status = 'active'", code
            )
            return await self._load(conn, row)

    async def export(self, auth_id: UUID) -> list[dict[str, Any]]:
        async with self._pool.acquire() as conn:
            rows: Sequence[asyncpg.Record] = await conn.fetch(
                """
                SELECT nr.id, ri.title AS caminho, nr.pace AS ritmo, nr.hours_per_week AS horas_por_semana,
                       nr.status, nr.share_code IS NOT NULL AS compartilhada, nr.steps AS etapas, nr.created_at,
                       COALESCE(json_agg(json_build_object('etapa', p.step_key, 'feita_em', p.done_at,
                                'nota', p.evidence)) FILTER (WHERE p.step_key IS NOT NULL), '[]') AS progresso
                FROM navigator_routes nr
                JOIN users u ON u.id = nr.user_id
                LEFT JOIN roles_i18n ri ON ri.role_id = nr.role_id AND ri.locale = 'pt-BR'
                LEFT JOIN navigator_step_progress p ON p.route_id = nr.id
                WHERE u.auth_provider_id = $1 GROUP BY nr.id, ri.title ORDER BY nr.created_at
                """,
                str(auth_id),
            )
        out = []
        for r in rows:
            item = {k: v for k, v in dict(r).items() if k != "id"}
            for k in ("etapas", "progresso"):
                if isinstance(item[k], str):
                    item[k] = json.loads(item[k])
            out.append(item)
        return out
