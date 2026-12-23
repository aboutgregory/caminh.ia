-- =============================================================================
-- 003 — navegador de carreira: rota salva por pessoa + progresso por etapa
-- (decisões D6–D8 do escopo do navegador, aprovado em 23/12/2026)
-- =============================================================================

BEGIN;
SET search_path = app, public;

-- snapshot da rota gerada pelo engine no momento em que a pessoa salvou: as etapas não mudam
-- se o seed mudar depois. Não guarda experiências nem texto livre do usuário.
CREATE TABLE navigator_routes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id         INT NOT NULL REFERENCES roles(id),
    pace            TEXT NOT NULL CHECK (pace IN ('rapida', 'equilibrada', 'profunda')),
    hours_per_week  SMALLINT NOT NULL CHECK (hours_per_week IN (5, 10, 20)),
    steps           JSONB NOT NULL CHECK (jsonb_typeof(steps) = 'array'),
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    -- link público só-leitura (D8); NULL = não compartilhada
    share_code      TEXT UNIQUE CHECK (share_code ~ '^[A-Za-z0-9_-]{16,32}$'),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- uma rota ativa por pessoa; trocar de caminho arquiva a anterior (D7)
CREATE UNIQUE INDEX navigator_routes_one_active ON navigator_routes (user_id) WHERE status = 'active';
CREATE TRIGGER navigator_routes_updated_at BEFORE UPDATE ON navigator_routes
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE navigator_step_progress (
    route_id   UUID NOT NULL REFERENCES navigator_routes(id) ON DELETE CASCADE,
    step_key   TEXT NOT NULL CHECK (length(step_key) BETWEEN 1 AND 80),
    done_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    evidence   TEXT CHECK (length(evidence) <= 280),   -- nota opcional; nunca vai para o link público
    PRIMARY KEY (route_id, step_key)
);

ALTER TABLE navigator_routes ENABLE ROW LEVEL SECURITY;          -- sem policy: só o backend (dono) acessa
ALTER TABLE navigator_step_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON navigator_routes, navigator_step_progress FROM PUBLIC;
DO $$
DECLARE r TEXT;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON app.navigator_routes, app.navigator_step_progress FROM %I', r);
        END IF;
    END LOOP;
END;
$$;

COMMIT;
