# caminh.ia

assistente de IA do **CarrerMatch** (BHO) que combina experiências profissionais **e pessoais** para revelar caminhos de carreira inesperados — e conecta a pessoa a mentores que já percorreram esses caminhos.

> habilidades aparentemente desconectadas são o ativo mais diferenciado de uma pessoa. o caminh.ia trata isso como dado de entrada, não como exceção.

**status:** MVP v2 em desenvolvimento — reescrita pós-beta Lovable (`caminho.lovable.app`). sprint 0 (fundação) concluído.

---

## como funciona

```
3–5 experiências (texto livre)
        │
        ├──► ItemBasedRecommender   cosine entre vetores TF-IDF de habilidades
        ├──► KnowledgeGraphEngine   transições de carreira (career_transitions)
        └──► HybridPipeline         combina, pondera, seleciona 6–21 caminhos
                    │
                    ▼
        Claude API — descreve cada caminho em pt-BR (não seleciona)
                    │
                    ▼
        mapa de ilhas + cards → mentor matching (user-based CF)
```

os algoritmos próprios escolhem e rankeiam; o Claude só escreve as descrições contextualizadas (ADR-02). todo evento é registrado em `behavioral_events` para treinar o modelo próprio da fase 2.

## stack

| camada | tecnologia |
|---|---|
| backend | FastAPI · Python 3.12 · asyncpg · Pydantic v2 |
| banco | PostgreSQL 16 (knowledge graph relacional, sem Neo4j no MVP) |
| IA | Claude API (descrições) · TF-IDF + cosine (fase 2: embeddings) |
| frontend | React 18 · Vite 5 · TypeScript · Tailwind · shadcn/ui |
| auth / e-mail | Supabase Auth (Google + LinkedIn) · Resend |

## estrutura

```
backend/carrermatch/
├── main.py, config.py           FastAPI + pool asyncpg + GET /health
├── recommender/
│   ├── models/domain.py         entidades puras (RN-01..RN-09 validadas)
│   ├── repositories/            Protocol + Postgres + InMemory
│   ├── engines/                 item-based, knowledge graph, hybrid, mentor (sprints 1–3)
│   └── tests/
└── db/
    ├── migrations/001_initial_schema.sql
    └── seeds/data/*.json        17 setores · 77 habilidades · 84 cargos · 315 transições
frontend/                        sprint 3
tools/collab/                    ponte MCP claude code ↔ antigravity
research/                        PoCs (classificação supervisionada)
```

## ambiente de desenvolvimento (Windows)

```powershell
git clone https://github.com/aboutgregory/caminh.ia.git caminh.ia
cd caminh.ia
powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1
```

O script é idempotente: instala os pré-requisitos que faltarem (Git, Python 3.12, Node LTS, GitHub CLI), cria o `backend\.venv`, roda o `npm ci`, cria os `.env` a partir dos exemplos, instala o pre-commit, registra a ponte MCP no Antigravity e termina rodando os testes e o build.

**O que não está no GitHub e precisa ser copiado à mão** (o repositório é público):

| arquivo | o que é |
|---|---|
| `backend\.env`, `frontend\.env` | segredos (senha do banco, chaves). nunca por chat, e-mail ou commit |
| `caminhia-*.md`, `carrermatch-claude-code-handoff.md`, `arquitetura_previsao_carreira.md` | PRD, TRD, roadmap e documentos de segurança, internos da BHO |

Não é preciso copiar `.collab\antigravity_env.json`: ele é regerado pelo handshake a cada sessão do Antigravity.

### rodar

```powershell
backend\.venv\Scripts\python.exe -m uvicorn carrermatch.main:app --app-dir backend --reload   # API :8000
npm --prefix frontend run dev                                                                # web :5173
backend\.venv\Scripts\python.exe -m pytest -q backend                                        # testes
```

Sem `DATABASE_URL`, a API usa o seed em memória; sem `ANTHROPIC_API_KEY`, as descrições usam o fallback local. Use sempre `python -m ...`: o Controle de Aplicativos do Windows pode bloquear os `.exe` gerados pelo pip.

## desenvolvimento colaborativo

o projeto é construído por dois agentes em loop de revisão cruzada — **claude code** (arquitetura, algoritmos, backend) e **antigravity / gemini** (produto, design, frontend, infra). quem escreve é o responsável no RACI; o outro revisa; até 3 rodadas antes de escalar. detalhes em [`.collab/PROTOCOL.md`](.collab/PROTOCOL.md).

## documentação

- [PoC de classificação supervisionada](research/poc-classificacao-supervisionada/README.md)
- PRD, TRD e roadmap são documentos internos da BHO e não são versionados neste repositório público.

## roadmap

| fase | quando | o quê |
|---|---|---|
| **1 — MVP** | 8 semanas | backend, engines, Claude API, frontend reescrito, mentores |
| 2 — modelo próprio | após 1.000 usuários | embeddings, Faiss, Markov → LSTM, HDBSCAN |
| 3 — LTP engine | após fase 2 | grafo de plasticidade, classificador + SHAP |
