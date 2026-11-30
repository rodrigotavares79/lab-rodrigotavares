-- B36 · Fotos mensais (B22) também por unidade organizacional, para as
-- tendências do dashboard, do relatório executivo e da página Tendências
-- filtradas por unidade. unidade_id preenchida = foto da unidade somando as
-- que estão abaixo dela; projeto_id e unidade_id nulos = portfólio.

BEGIN;

ALTER TABLE fotos_indicadores
  ADD COLUMN IF NOT EXISTS unidade_id integer REFERENCES unidades_organizacionais(id) ON DELETE CASCADE;
ALTER TABLE fotos_indicadores DROP CONSTRAINT IF EXISTS ck_fotos_projeto_ou_unidade;
ALTER TABLE fotos_indicadores
  ADD CONSTRAINT ck_fotos_projeto_ou_unidade CHECK (projeto_id IS NULL OR unidade_id IS NULL);

DROP INDEX IF EXISTS uq_fotos_indicadores_mes_projeto;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fotos_indicadores_mes_escopo
  ON fotos_indicadores (referencia, COALESCE(projeto_id, 0), COALESCE(unidade_id, 0));

COMMIT;
