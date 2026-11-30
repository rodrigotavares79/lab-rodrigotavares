-- B33 · Níveis das unidades organizacionais no padrão do organograma:
-- Presidência, Hiperintendência, Superintendência, Diretoria, Gerência Geral,
-- Gerência Executiva, Gerência e Área. A unidade-mãe pode ser de qualquer
-- nível acima (regra de grau em lib/estruturaRegras.ts). O banco garante o
-- essencial: nível conhecido, Presidência no topo e, sem mãe, só Presidência
-- ou unidades de grau 2 (Hiperintendência, Superintendência, Diretoria).
-- Os níveis antigos (Diretoria, Gerência, Área) continuam válidos.

BEGIN;

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tabela, conname
    FROM pg_constraint
    WHERE contype = 'c'
      AND conrelid::regclass::text IN ('unidades_organizacionais', 'solicitacoes_cadastro')
      AND pg_get_constraintdef(oid) LIKE '%nivel%'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tabela, c.conname);
  END LOOP;
END $$;

ALTER TABLE unidades_organizacionais
  ADD CONSTRAINT ck_unidades_nivel CHECK (nivel IN ('Presidência', 'Hiperintendência', 'Superintendência', 'Diretoria',
                                                    'Gerência Geral', 'Gerência Executiva', 'Gerência', 'Área')),
  ADD CONSTRAINT ck_unidades_presidencia_topo CHECK (nivel <> 'Presidência' OR pai_id IS NULL),
  ADD CONSTRAINT ck_unidades_sem_mae CHECK (pai_id IS NOT NULL OR nivel IN ('Presidência', 'Hiperintendência', 'Superintendência', 'Diretoria'));

ALTER TABLE solicitacoes_cadastro
  ADD CONSTRAINT ck_solicitacoes_nivel CHECK (nivel IS NULL OR nivel IN ('Presidência', 'Hiperintendência', 'Superintendência', 'Diretoria',
                                                                        'Gerência Geral', 'Gerência Executiva', 'Gerência', 'Área'));

COMMIT;
