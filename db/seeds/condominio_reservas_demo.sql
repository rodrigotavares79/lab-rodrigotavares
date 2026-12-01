-- Reservas de demonstração do salão de festas (dados fictícios).
--
-- ATENÇÃO: APAGA as reservas do primeiro condomínio (demonstração) e recria algumas, com
-- datas relativas a hoje. Só mexe em cond_reservas — nada do sistema de
-- Gestão de Riscos é tocado.
--
-- Rode DEPOIS de 0043_condominio_reservas.sql e de condominio_demo.sql
-- (usa as unidades "Bloco X, Apto Y" criadas lá).

BEGIN;

DELETE FROM cond_reservas WHERE condominio_id = (SELECT min(id) FROM cond_condominios);

INSERT INTO cond_reservas (
  condominio_id, area_id, unidade_id, unidade_rotulo, data, periodo, preparo, status,
  valor_taxa, taxa_situacao, observacao, reservado_por_email, reservado_por_nome,
  regulamento_aceito_em, criado_em, cancelado_em, cancelado_por, motivo_cancelamento
)
SELECT a.condominio_id, a.id, u.id, t.nome || ', ' || u.nome,
       current_date + v.dias, v.periodo, v.preparo, v.status,
       round(c.salario_minimo * a.taxa_percentual / 100, 2),
       v.taxa_situacao, v.obs, v.email, v.nome,
       now() - make_interval(days => v.criada_ha), now() - make_interval(days => v.criada_ha),
       CASE WHEN v.status = 'Cancelada' THEN now() - interval '1 day' END,
       CASE WHEN v.status = 'Cancelada' THEN v.email END,
       CASE WHEN v.status = 'Cancelada' THEN 'Mudança de planos.' END
FROM (VALUES
  ('Bloco 2', 'Apto 204', 'juliana.costa@example.com', 'Juliana Costa', 17, 'Noite', true, 'Confirmada', 'A cobrar', 'Aniversário de 40 anos', 20),
  ('Bloco 2', 'Apto 103', 'bruno.carvalho@example.com', 'Bruno Carvalho', 24, 'Dia inteiro', false, 'Confirmada', 'A cobrar', 'Confraternização da família', 12),
  ('Bloco 3', 'Apto 102', 'larissa.souza@example.com', 'Larissa Souza', 31, 'Tarde', false, 'Confirmada', 'A cobrar', 'Chá de bebê', 8),
  ('Bloco 1', 'Apto 404', 'thiago.barbosa@example.com', 'Thiago Barbosa', 31, 'Noite', false, 'Confirmada', 'A cobrar', NULL, 5),
  ('Bloco 1', 'Apto 101', 'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', 45, 'Dia inteiro', true, 'Confirmada', 'A cobrar', 'Ensaio aberto do trio', 3),
  ('Bloco 3', 'Apto 308', 'beatriz.gomes@example.com', 'Beatriz Gomes', 38, 'Manhã', false, 'Cancelada', 'Dispensada', 'Reunião de condôminos do Bloco 3', 15),
  ('Bloco 1', 'Apto 105', 'fernanda.lima@example.com', 'Fernanda Lima', -6, 'Noite', false, 'Confirmada', 'A cobrar', 'Aniversário', 40)
) AS v(torre, apto, email, nome, dias, periodo, preparo, status, taxa_situacao, obs, criada_ha)
JOIN cond_areas a ON a.nome = 'Salão de festas' AND a.condominio_id = (SELECT min(id) FROM cond_condominios)
JOIN cond_condominios c ON c.id = a.condominio_id
JOIN cond_torres t ON t.condominio_id = a.condominio_id AND t.nome = v.torre
JOIN cond_unidades u ON u.torre_id = t.id AND u.nome = v.apto;

COMMIT;
