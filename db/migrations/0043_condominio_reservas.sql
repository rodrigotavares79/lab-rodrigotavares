-- Gestão de Condomínio — reserva de áreas comuns (dez/2026).
--
-- * cond_areas: áreas que podem ser reservadas (salão de festas,
--   churrasqueira...), cada uma com seu regulamento e suas regras.
-- * cond_reservas: as reservas. Valem na hora; cancelar não apaga.
-- * cond_condominios.salario_minimo: base da taxa de uso (percentual do
--   salário mínimo), atualizada pelo síndico em Configurações.
--
-- Só mexe em tabelas do módulo de Condomínio. Nenhuma tabela do sistema de
-- Gestão de Riscos é tocada.
--
-- Rode no SQL Editor do Neon (ou via
-- `psql "$DATABASE_URL" -f db/migrations/0043_condominio_reservas.sql`).
-- Idempotente — pode rodar mais de uma vez sem erro.

BEGIN;

ALTER TABLE cond_condominios ADD COLUMN IF NOT EXISTS salario_minimo numeric(10,2) NOT NULL DEFAULT 1621.00;

CREATE TABLE IF NOT EXISTS cond_areas (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  nome text NOT NULL,
  regulamento text,
  permite_periodos boolean NOT NULL DEFAULT true,
  permite_preparo boolean NOT NULL DEFAULT true,
  antecedencia_min_dias integer NOT NULL DEFAULT 15 CHECK (antecedencia_min_dias BETWEEN 0 AND 365),
  antecedencia_max_dias integer NOT NULL DEFAULT 90 CHECK (antecedencia_max_dias BETWEEN 1 AND 730),
  limite_mes_unidade integer NOT NULL DEFAULT 2 CHECK (limite_mes_unidade BETWEEN 1 AND 31),
  taxa_percentual numeric(6,2) NOT NULL DEFAULT 10 CHECK (taxa_percentual BETWEEN 0 AND 1000),
  cancelamento_dias integer NOT NULL DEFAULT 10 CHECK (cancelamento_dias BETWEEN 0 AND 365),
  ordem integer NOT NULL DEFAULT 0,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz,
  atualizado_por text,
  CHECK (antecedencia_min_dias <= antecedencia_max_dias)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cond_areas_nome ON cond_areas (condominio_id, lower(nome));

-- Salão de festas com as regras combinadas, para todo condomínio que ainda
-- não tem nenhuma área.
INSERT INTO cond_areas (condominio_id, nome, regulamento, ordem)
SELECT c.id, 'Salão de festas',
  'Regulamento de uso do salão de festas — o síndico deve substituir este texto pelo regulamento aprovado.' || chr(10) || chr(10) ||
  '1. A reserva é feita pelo sistema, com 15 a 90 dias de antecedência, e vale na hora.' || chr(10) ||
  '2. Cada unidade pode fazer até 2 reservas por mês.' || chr(10) ||
  '3. É cobrada taxa de limpeza de 10% do salário mínimo, no boleto do condomínio.' || chr(10) ||
  '4. Cancelamento sem cobrança até 10 dias corridos antes da data; depois disso, a taxa é mantida.' || chr(10) ||
  '5. Quem precisar preparar o ambiente pode reservar também o dia anterior, se estiver livre.',
  1
FROM cond_condominios c
WHERE NOT EXISTS (SELECT 1 FROM cond_areas a WHERE a.condominio_id = c.id);

CREATE TABLE IF NOT EXISTS cond_reservas (
  id serial PRIMARY KEY,
  condominio_id integer NOT NULL REFERENCES cond_condominios(id),
  area_id integer NOT NULL REFERENCES cond_areas(id),
  unidade_id integer NOT NULL REFERENCES cond_unidades(id),
  unidade_rotulo text NOT NULL,
  data date NOT NULL,
  periodo text NOT NULL CHECK (periodo IN ('Dia inteiro', 'Manhã', 'Tarde', 'Noite')),
  preparo boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'Confirmada' CHECK (status IN ('Confirmada', 'Cancelada')),
  valor_taxa numeric(10,2) NOT NULL DEFAULT 0,
  -- A cobrar: entra no boleto. Dispensada: cancelada dentro do prazo ou
  -- liberada pelo síndico.
  taxa_situacao text NOT NULL DEFAULT 'A cobrar' CHECK (taxa_situacao IN ('A cobrar', 'Dispensada')),
  observacao text,
  reservado_por_email text NOT NULL,
  reservado_por_nome text,
  regulamento_aceito_em timestamptz NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  cancelado_em timestamptz,
  cancelado_por text,
  motivo_cancelamento text
);
CREATE INDEX IF NOT EXISTS idx_cond_reservas_area_data ON cond_reservas (area_id, data) WHERE status = 'Confirmada';
CREATE INDEX IF NOT EXISTS idx_cond_reservas_unidade ON cond_reservas (unidade_id, data);

COMMIT;
