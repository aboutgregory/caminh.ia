"""Lançador portátil das pontes MCP (sem caminhos absolutos no .mcp.json).

    py tools/collab/run_bridge.py antigravity     # Claude Code → Antigravity
    py tools/collab/run_bridge.py claude          # Antigravity → Claude Code

Só usa a biblioteca padrão: roda com qualquer Python, descobre a raiz do repositório pela
própria localização e executa a ponte com o Python do backend/.venv (onde está o pacote `mcp`).
O stdio é herdado, então o protocolo MCP passa direto pelo processo filho.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BRIDGES = {
    "antigravity": ROOT / "tools" / "collab" / "antigravity_mcp.py",
    "claude": ROOT / "tools" / "collab" / "claude_mcp.py",
}


def venv_python() -> Path:
    for candidate in (ROOT / "backend" / ".venv" / "Scripts" / "python.exe", ROOT / "backend" / ".venv" / "bin" / "python"):
        if candidate.exists():
            return candidate
    sys.exit("backend/.venv não encontrado: rode scripts/setup-dev.ps1 antes de usar as pontes MCP")


def main() -> int:
    name = sys.argv[1] if len(sys.argv) > 1 else ""
    if name not in BRIDGES:
        sys.exit(f"uso: run_bridge.py [{'|'.join(BRIDGES)}]")
    return subprocess.call([str(venv_python()), str(BRIDGES[name])], cwd=ROOT)


if __name__ == "__main__":
    sys.exit(main())
