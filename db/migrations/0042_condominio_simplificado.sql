-- Gestão de Condomínio — versão simplificada (dez/2026).
--
-- O que muda:
--   * Status: Aberto, Em andamento, Concluído, Cancelado (eram 7).
--   * Urgência: Urgente ou Normal, escolhida por quem abre (era fixa por
--     serviço, em 3 níveis).
--   * Categorias simples, configuráveis pelo síndico, no lugar do Catálogo
--     de Serviços (que deixa de ser usado, mas a tabela fica no banco).
--   * Prazo em tempo corrido: urgente em horas, normal em dias, definidos
--     nas Configurações do condomínio (era SLA em horas por serviço).
--   * Estrutura do condomínio: torres/blocos (opcionais) e unidades.
--   * Tabela de condomínios, já pensando em atender mais de um condomínio.
--
-- ATENÇÃO: este arquivo só mexe em tabelas do módulo de Condomínio
-- (chamados, chamados_historico, fornecedores, comunicados e as novas
-- cond_*). Nenhuma tabela do sistema de Gestão de Riscos é tocada.
--
-- Não apaga dados: chamados existentes têm status e urgência convertidos
-- para o novo modelo. Para trocar os dados fictícios pelos novos dados de
-- demonstração, rode depois db/seeds/condominio_demo.sql.
--
-- Rode no SQL Editor do Neon (ou via
-- `psql "$DATABASE_URL" -f db/migrations/0042_condominio_simplificado.sql`).
-- Idempotente — pode rodar mais de uma vez sem erro.

BEGIN;

-- 1) Condomínio e suas configurações -------------------------------------

CREATE TABLE IF NOT EXISTS cond_condominios (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  prazo_urgente_horas integer NOT NULL DEFAULT 24 CHECK (prazo_urgente_horas BETWEEN 1 AND 720),
  prazo_normal_dias integer NOT NULL DEFAULT 7 CHECK (prazo_normal_dias BETWEEN 1 AND 90),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz,
  atualizado_por text
);

INSERT INTO cond_condominios (nome)
SELECT 'Pontões de Santo Agostinho'
WHERE NOT EXISTS (SELECT 1 FROM cond_condominios);

-- 2) Torres/blocos (opcionais) e unidades --------------------------------

CREATE TABLE IF NOT EXISTS cond_torres (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  nome text NOT NULL,
  ordem integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_torres_nome ON cond_torres (condominio_id, lower(nome));

CREATE TABLE IF NOT EXISTS cond_unidades (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  torre_id integer REFERENCES cond_torres(id),
  nome text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_unidades_nome ON cond_unidades (condominio_id, COALESCE(torre_id, 0), lower(nome));
CREATE INDEX IF NOT EXISTS idx_cond_unidades_torre ON cond_unidades (torre_id);

-- 3) Categorias de chamado -------------------------------------------------

CREATE TABLE IF NOT EXISTS cond_categorias (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  nome text NOT NULL,
  ordem integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz,
  atualizado_por text
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_categorias_nome ON cond_categorias (condominio_id, lower(nome));

-- Categorias padrão para todo condomínio que ainda não tem nenhuma.
INSERT INTO cond_categorias (condominio_id, nome, ordem)
SELECT c.id, v.nome, v.ordem
FROM cond_condominios c
CROSS JOIN (VALUES
  ('Manutenção', 1),
  ('Limpeza', 2),
  ('Portaria e Segurança', 3),
  ('Convivência e Barulho', 4),
  ('Administrativo', 5),
  ('Outros', 6)
) AS v(nome, ordem)
WHERE NOT EXISTS (SELECT 1 FROM cond_categorias x WHERE x.condominio_id = c.id);

-- 4) Novas colunas nas tabelas do condomínio -----------------------------

ALTER TABLE chamados ADD COLUMN IF NOT EXISTS condominio_id integer REFERENCES cond_condominios(id);
ALTER TABLE chamados ADD COLUMN IF NOT EXISTS categoria_id integer REFERENCES cond_categorias(id);
ALTER TABLE chamados ADD COLUMN IF NOT EXISTS unidade_id integer REFERENCES cond_unidades(id);
ALTER TABLE chamados ADD COLUMN IF NOT EXISTS area_comum boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_chamados_condominio ON chamados (condominio_id);

ALTER TABLE fornecedores ADD COLUMN IF NOT EXISTS condominio_id integer REFERENCES cond_condominios(id);
ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS condominio_id integer REFERENCES cond_condominios(id);

UPDATE chamados SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;
UPDATE fornecedores SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;
UPDATE comunicados SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;

-- 5) Converter chamados existentes para o novo modelo --------------------

UPDATE chamados SET status = CASE
    WHEN status IN ('Novo', 'Reaberto') THEN 'Aberto'
    WHEN status IN ('Aguardando fornecedor', 'Paralisado') THEN 'Em andamento'
    WHEN status = 'Resolvido' THEN 'Concluído'
    ELSE status
  END
WHERE status IN ('Novo', 'Reaberto', 'Aguardando fornecedor', 'Paralisado', 'Resolvido');

UPDATE chamados_historico SET
  status_anterior = CASE
    WHEN status_anterior IN ('Novo', 'Reaberto') THEN 'Aberto'
    WHEN status_anterior IN ('Aguardando fornecedor', 'Paralisado') THEN 'Em andamento'
    WHEN status_anterior = 'Resolvido' THEN 'Concluído'
    ELSE status_anterior
  END,
  status_novo = CASE
    WHEN status_novo IN ('Novo', 'Reaberto') THEN 'Aberto'
    WHEN status_novo IN ('Aguardando fornecedor', 'Paralisado') THEN 'Em andamento'
    WHEN status_novo = 'Resolvido' THEN 'Concluído'
    ELSE status_novo
  END
WHERE status_anterior IN ('Novo', 'Reaberto', 'Aguardando fornecedor', 'Paralisado', 'Resolvido')
   OR status_novo IN ('Novo', 'Reaberto', 'Aguardando fornecedor', 'Paralisado', 'Resolvido');

UPDATE chamados SET urgencia = 'Normal' WHERE urgencia IS NULL OR urgencia NOT IN ('Urgente', 'Normal');

-- Categoria a partir do serviço antigo do catálogo.
UPDATE chamados c SET categoria_id = cat.id
FROM catalogo_servicos s, cond_categorias cat
WHERE c.categoria_id IS NULL
  AND s.id = c.tipo_id
  AND cat.condominio_id = c.condominio_id
  AND cat.nome = CASE
    WHEN s.categoria = 'Limpeza' THEN 'Limpeza'
    WHEN s.categoria = 'Portaria e Segurança' THEN 'Portaria e Segurança'
    WHEN s.categoria = 'Convivência' THEN 'Convivência e Barulho'
    WHEN s.categoria IN ('Hidráulica', 'Elétrica', 'Elevadores', 'Manutenção Predial', 'Jardinagem', 'Lazer') THEN 'Manutenção'
    ELSE 'Outros'
  END;
UPDATE chamados c SET categoria_id = cat.id
FROM cond_categorias cat
WHERE c.categoria_id IS NULL AND cat.condominio_id = c.condominio_id AND cat.nome = 'Outros';

ALTER TABLE chamados ALTER COLUMN status SET DEFAULT 'Aberto';
ALTER TABLE chamados ALTER COLUMN urgencia SET DEFAULT 'Normal';

-- Garantias no banco: só os valores novos entram daqui em diante.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_chamados_status') THEN
    ALTER TABLE chamados ADD CONSTRAINT chk_chamados_status
      CHECK (status IN ('Aberto', 'Em andamento', 'Concluído', 'Cancelado'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_chamados_urgencia') THEN
    ALTER TABLE chamados ADD CONSTRAINT chk_chamados_urgencia
      CHECK (urgencia IN ('Urgente', 'Normal'));
  END IF;
END $$;

COMMIT;
