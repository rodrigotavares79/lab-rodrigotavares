-- Gestão de Condomínio — documentos (dez/2026).
--
-- Regimento, convenção, normas, contratos, atas e prestação de contas de
-- cada condomínio. O arquivo fica no Blob store PRIVADO (CONDOMINIO_BLOB) e
-- só abre pela rota /api/condominio-documentos/[id]/arquivo, que confere o
-- condomínio e a visibilidade a cada acesso. Visibilidade por documento:
-- todos os moradores ou só a administração (síndico e conselheiros).
-- Só o síndico envia, edita e arquiva.
--
-- Só cria tabela do módulo de Condomínio. Nenhuma tabela do sistema de
-- Gestão de Riscos é tocada. Não apaga nada. Idempotente.

BEGIN;

CREATE TABLE IF NOT EXISTS cond_documentos (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  titulo text NOT NULL,
  categoria text NOT NULL
    CHECK (categoria IN ('regimento', 'normas', 'contratos', 'atas', 'financeiro', 'outros')),
  descricao text,
  visibilidade text NOT NULL DEFAULT 'todos' CHECK (visibilidade IN ('todos', 'administracao')),
  data_documento date,
  arquivo_url text NOT NULL,
  nome_arquivo text NOT NULL,
  tipo_arquivo text NOT NULL,
  tamanho_bytes integer NOT NULL,
  arquivado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por_email text NOT NULL,
  criado_por_nome text,
  atualizado_em timestamptz,
  atualizado_por text
);
CREATE INDEX IF NOT EXISTS idx_cond_documentos_condominio ON cond_documentos (condominio_id, categoria);

COMMIT;
