-- B35 · Tipos de ativo cadastráveis (Administração → Tipos de ativo).
-- Antes, a lista era fixa no código e numa restrição do banco. Agora fica na
-- tabela tipos_ativo; sistemas_criticos.tipo aponta para o nome do tipo, com
-- ON UPDATE CASCADE: renomear um tipo renomeia nos ativos que o usam. Tipo não
-- se exclui; desativado, deixa de aparecer para ativos novos.

BEGIN;

CREATE TABLE IF NOT EXISTS tipos_ativo (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  descricao text,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por_email text,
  CONSTRAINT uq_tipos_ativo_nome UNIQUE (nome),
  CHECK (length(btrim(nome)) >= 2)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tipos_ativo_nome_chave ON tipos_ativo (lower(btrim(nome)));

INSERT INTO tipos_ativo (nome, descricao) VALUES
  ('Sistema', 'Aplicação ou sistema de informação.'),
  ('Processo', 'Processo de negócio ou de suporte.'),
  ('Infraestrutura', 'Rede, servidores, datacenter e demais componentes de infraestrutura.'),
  ('Dados', 'Bases de dados e conjuntos de informação.'),
  ('Fornecedor', 'Terceiro ou serviço contratado.')
ON CONFLICT (nome) DO NOTHING;

-- Tipos em uso que não estejam na lista (não deveria haver, por causa da
-- restrição antiga) entram também, para a chave estrangeira valer.
INSERT INTO tipos_ativo (nome)
SELECT DISTINCT tipo FROM sistemas_criticos WHERE tipo IS NOT NULL
ON CONFLICT (nome) DO NOTHING;

ALTER TABLE sistemas_criticos DROP CONSTRAINT IF EXISTS sistemas_criticos_tipo_valido;
ALTER TABLE sistemas_criticos ALTER COLUMN tipo DROP DEFAULT;
ALTER TABLE sistemas_criticos DROP CONSTRAINT IF EXISTS fk_sistemas_criticos_tipo;
ALTER TABLE sistemas_criticos
  ADD CONSTRAINT fk_sistemas_criticos_tipo FOREIGN KEY (tipo) REFERENCES tipos_ativo (nome) ON UPDATE CASCADE;

DROP TRIGGER IF EXISTS trg_log_alteracoes ON tipos_ativo;
CREATE TRIGGER trg_log_alteracoes AFTER INSERT OR UPDATE OR DELETE ON tipos_ativo
  FOR EACH ROW EXECUTE FUNCTION fn_log_alteracoes();

COMMIT;
