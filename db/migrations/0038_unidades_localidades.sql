-- B30 · Unidade organizacional e localidade.
--
-- Todo risco passa a pertencer a uma unidade organizacional (quem responde) e
-- pode ter uma localidade (onde acontece) e um projeto (contexto). O projeto
-- deixa de ser obrigatório. O mesmo vale para ativos críticos e assessments.
--
-- - unidades_organizacionais: hierarquia Diretoria -> Gerência -> Área. O
--   risco pode ficar em qualquer nível; relatórios somam a árvore abaixo.
-- - localidades: lista plana (sede, escola, clube, unidade de negócio, data
--   center...), com cidade e UF.
-- - Registros existentes ficam sem unidade (NULL) e aparecem no alerta
--   "Riscos sem unidade" até serem classificados pela tela. A obrigatoriedade
--   para registros novos é aplicada pela aplicação.
-- - solicitacoes_cadastro substitui solicitacoes_projeto (criada na 0037 e
--   ainda vazia): o mesmo pedido de inclusão serve para projeto, unidade e
--   localidade. A migração recusa a troca se houver solicitação gravada.
--
-- Regras: lib/estruturaRegras.ts (testes em tests/estruturaRegras.test.mts).

BEGIN;

CREATE TABLE IF NOT EXISTS unidades_organizacionais (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  sigla text,
  nivel text NOT NULL CHECK (nivel IN ('Diretoria', 'Gerência', 'Área')),
  pai_id integer REFERENCES unidades_organizacionais(id),
  responsavel_nome text,
  responsavel_email text,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por_email text,
  CHECK ((nivel = 'Diretoria') = (pai_id IS NULL)),
  CHECK (pai_id IS NULL OR pai_id <> id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_unidades_nome ON unidades_organizacionais (coalesce(pai_id, 0), lower(btrim(nome)));
CREATE INDEX IF NOT EXISTS idx_unidades_pai ON unidades_organizacionais (pai_id);

CREATE TABLE IF NOT EXISTS localidades (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('Sede', 'Escola', 'Clube', 'Unidade de negócio', 'Data center', 'Outro')),
  cidade text,
  uf char(2),
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por_email text
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_localidades_nome ON localidades (lower(btrim(nome)));

-- Projeto opcional; unidade e localidade nos três cadastros.
ALTER TABLE riscos ALTER COLUMN projeto_id DROP NOT NULL;
ALTER TABLE riscos ADD COLUMN IF NOT EXISTS unidade_id integer REFERENCES unidades_organizacionais(id);
ALTER TABLE riscos ADD COLUMN IF NOT EXISTS localidade_id integer REFERENCES localidades(id);
CREATE INDEX IF NOT EXISTS idx_riscos_unidade ON riscos (unidade_id);
CREATE INDEX IF NOT EXISTS idx_riscos_localidade ON riscos (localidade_id);

ALTER TABLE sistemas_criticos ALTER COLUMN projeto_id DROP NOT NULL;
ALTER TABLE sistemas_criticos ADD COLUMN IF NOT EXISTS unidade_id integer REFERENCES unidades_organizacionais(id);
ALTER TABLE sistemas_criticos ADD COLUMN IF NOT EXISTS localidade_id integer REFERENCES localidades(id);

ALTER TABLE assessments ALTER COLUMN projeto_id DROP NOT NULL;
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS unidade_id integer REFERENCES unidades_organizacionais(id);
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS localidade_id integer REFERENCES localidades(id);

-- Solicitações de inclusão para os três cadastros.
DO $$
BEGIN
  IF to_regclass('public.solicitacoes_projeto') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM solicitacoes_projeto) THEN
      RAISE EXCEPTION 'solicitacoes_projeto tem registros: migre-os antes de rodar a 0038.';
    END IF;
    DROP TABLE solicitacoes_projeto;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS solicitacoes_cadastro (
  id serial PRIMARY KEY,
  cadastro text NOT NULL CHECK (cadastro IN ('projeto', 'unidade', 'localidade')),
  nome text NOT NULL,
  justificativa text NOT NULL,
  -- unidade: nível e unidade-mãe sugeridos; localidade: tipo, cidade e UF sugeridos.
  nivel text CHECK (nivel IS NULL OR nivel IN ('Diretoria', 'Gerência', 'Área')),
  pai_id integer REFERENCES unidades_organizacionais(id),
  tipo_localidade text,
  cidade text,
  uf char(2),
  situacao text NOT NULL DEFAULT 'Pendente' CHECK (situacao IN ('Pendente', 'Aprovada', 'Recusada')),
  solicitado_por_email text NOT NULL,
  solicitado_por_nome text,
  solicitado_em timestamptz NOT NULL DEFAULT now(),
  decidido_por_email text,
  decidido_por_nome text,
  decidido_em timestamptz,
  motivo_recusa text,
  projeto_id integer REFERENCES projetos(id),
  unidade_id integer REFERENCES unidades_organizacionais(id),
  localidade_id integer REFERENCES localidades(id),
  CHECK (situacao <> 'Recusada' OR btrim(coalesce(motivo_recusa, '')) <> ''),
  CHECK (situacao <> 'Aprovada' OR (cadastro = 'projeto' AND projeto_id IS NOT NULL)
                                OR (cadastro = 'unidade' AND unidade_id IS NOT NULL)
                                OR (cadastro = 'localidade' AND localidade_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_cadastro_situacao ON solicitacoes_cadastro (cadastro, situacao);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['unidades_organizacionais', 'localidades', 'solicitacoes_cadastro'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_log_alteracoes ON %I', t);
    EXECUTE format('CREATE TRIGGER trg_log_alteracoes AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION fn_log_alteracoes()', t);
  END LOOP;
END $$;

COMMIT;
