"""Plano da pessoa na Terra Fértil, para os cortes de acesso feitos no backend.

Regras (Gregory):
- caminhos: os 3 primeiros para todos; os demais (até 9) só para os planos pagos (29/12/2026).
- navegador completo: planos pagos (escopo D1, 23/12/2026).
Sem confirmação do plano (sem login, Terra Fértil fora do ar), vale o acesso aberto: nunca libera por falha.
"""

from __future__ import annotations

from carrermatch.api.auth import AuthUser
from carrermatch.integrations.terra_fertil import TerraFertilClient, TerraFertilUnavailable

PREMIUM_PLANS = frozenset({"semente", "grao", "especialista"})
FREE_PATHS = 3


async def has_premium(user: AuthUser | None, terra_fertil: TerraFertilClient | None) -> bool:
    if user is None or terra_fertil is None:
        return False
    try:
        membership = await terra_fertil.membership(user.token)
    except TerraFertilUnavailable:
        return False
    return membership.active and membership.plan in PREMIUM_PLANS
