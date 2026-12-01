-- Gestão de Condomínio — vários condomínios (dez/2026).
--
-- * cond_membros: quem participa de cada condomínio, com perfil e unidade
--   próprios em cada um. Substitui o perfil/unidade gravados no Clerk
--   (publicMetadata), que só comportavam um condomínio. Um mesmo e-mail pode
--   estar em vários condomínios e escolhe em qual trabalhar.
-- * cond_admins_plataforma: quem cria condomínios novos (tela Plataforma).
-- * cond_condominios.ativo: condomínio desativado some para todos.
--
-- Os vínculos de quem já usa o sistema (gravados no Clerk) são trazidos para
-- cá pela tela Plataforma › "Importar usuários atuais" — o banco não lê o
-- Clerk.
--
-- Só mexe em tabelas do módulo de Condomínio. Nenhuma tabela do sistema de
-- Gestão de Riscos é tocada. Não apaga nada.
--
-- Rode no SQL Editor do Neon (ou via
-- `psql "$DATABASE_URL" -f db/migrations/0045_condominio_multicondominio.sql`).
-- Idempotente — pode rodar mais de uma vez sem erro.

BEGIN;

ALTER TABLE cond_condominios ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;
ALTER TABLE cond_condominios ADD COLUMN IF NOT EXISTS criado_por text;

CREATE TABLE IF NOT EXISTS cond_membros (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  email text NOT NULL,
  nome text,
  clerk_user_id text,
  perfil text NOT NULL DEFAULT 'condomino'
    CHECK (perfil IN ('sindico', 'conselheiro', 'conselheiro_admin', 'condomino')),
  unidade_id integer REFERENCES cond_unidades(id),
  ativo boolean NOT NULL DEFAULT true,
  -- Sucessão de síndico: prazo (30 dias úteis) do conselheiro-admin.
  conselheiro_admin_prazo_ate timestamptz,
  conselheiro_admin_avisado boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por text,
  atualizado_em timestamptz,
  atualizado_por text
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_membros_email ON cond_membros (condominio_id, lower(email));
CREATE INDEX IF NOT EXISTS idx_cond_membros_email ON cond_membros (lower(email)) WHERE ativo;
-- No máximo um síndico e um conselheiro-admin ativos por condomínio.
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_membros_sindico ON cond_membros (condominio_id) WHERE ativo AND perfil = 'sindico';
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_membros_cons_admin ON cond_membros (condominio_id) WHERE ativo AND perfil = 'conselheiro_admin';

CREATE TABLE IF NOT EXISTS cond_admins_plataforma (
  email text PRIMARY KEY,
  criado_em timestamptz NOT NULL DEFAULT now()
);
INSERT INTO cond_admins_plataforma (email) VALUES ('tavaresrodrigo@gmail.com') ON CONFLICT DO NOTHING;

-- O síndico atual do condomínio já existente, para o sistema continuar
-- acessível logo depois do deploy (os demais vêm pela importação).
INSERT INTO cond_membros (condominio_id, email, nome, perfil, unidade_id, criado_por)
SELECT c.id, 'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', 'sindico',
       (SELECT u.id FROM cond_unidades u JOIN cond_torres t ON t.id = u.torre_id
        WHERE u.condominio_id = c.id AND t.nome = 'Bloco 1' AND u.nome = 'Apto 101' LIMIT 1),
       'migração 0045'
FROM cond_condominios c
WHERE c.id = (SELECT min(id) FROM cond_condominios)
  AND NOT EXISTS (SELECT 1 FROM cond_membros m WHERE m.condominio_id = c.id AND lower(m.email) = 'tavaresrodrigo@gmail.com');

-- Fornecedores e comunicados sem condomínio (de antes da 0042) ficam no
-- primeiro condomínio; daqui em diante todo registro tem dono.
UPDATE fornecedores SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;
UPDATE comunicados SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;
UPDATE chamados SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;

COMMIT;
