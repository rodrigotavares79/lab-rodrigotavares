-- Gestão de Condomínio — cadastro de avisos pela tela (dez/2026).
--
-- comunicados ganha: arquivamento (some do Início, fica no histórico),
-- "exibir até" (avisos temporários saem sozinhos), autoria da última edição
-- e o registro de quando foi enviado por e-mail.
--
-- Só mexe em tabelas do módulo de Condomínio. Nenhuma tabela do sistema de
-- Gestão de Riscos é tocada. Não apaga nada.
--
-- Rode no SQL Editor do Neon (ou via
-- `psql "$DATABASE_URL" -f db/migrations/0044_condominio_avisos.sql`).
-- Idempotente — pode rodar mais de uma vez sem erro.

BEGIN;

ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS exibir_ate date;
ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS arquivado_em timestamptz;
ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS atualizado_em timestamptz;
ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS atualizado_por text;
ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS email_enviado_em timestamptz;
ALTER TABLE comunicados ADD COLUMN IF NOT EXISTS email_destinatarios integer;

CREATE INDEX IF NOT EXISTS idx_comunicados_condominio ON comunicados (condominio_id, criado_em DESC);

COMMIT;
