-- Dados de demonstração do módulo de Gestão de Condomínio (versão
-- simplificada, dez/2026). TODOS os dados são fictícios.
--
-- ATENÇÃO: este script APAGA os chamados, o histórico, as mensagens, os
-- anexos, os comunicados, as reservas, as torres e as unidades do PRIMEIRO
-- condomínio cadastrado (o de demonstração) e recria
-- tudo do zero. Só mexe em tabelas do módulo de Condomínio — nada do
-- sistema de Gestão de Riscos é tocado. Fornecedores, categorias e
-- configurações são mantidos.
--
-- Cenário: condomínio com 3 blocos (1, 2 e 3), 5 andares, 10 apartamentos
-- por andar, mais a cobertura do Bloco 3 — 151 unidades. Os moradores de
-- teste do Clerk (scripts/seed-condominos.js) já usam esses rótulos
-- ("Bloco 2, Apto 204"), então são ligados à unidade automaticamente.
-- Chamados espalhados pelos últimos ~40 dias, com poucos atrasados.
--
-- Rode DEPOIS da migração 0042_condominio_simplificado.sql:
--   psql "$DATABASE_URL" -f db/seeds/condominio_demo.sql
-- (ou cole no SQL Editor do Neon).

BEGIN;

-- 1) Limpeza — só do condomínio de demonstração (o primeiro cadastrado);
--    os demais condomínios não são tocados.
CREATE TEMP TABLE seed_alvo ON COMMIT DROP AS SELECT min(id) AS id FROM cond_condominios;

-- Membros (migração 0045) guardam a unidade: anota pelo nome para religar
-- depois que as unidades forem recriadas.
CREATE TEMP TABLE seed_membros_unidade (membro_id integer, torre text, unidade text) ON COMMIT DROP;
DO $$
BEGIN
  IF to_regclass('cond_membros') IS NOT NULL THEN
    INSERT INTO seed_membros_unidade
    SELECT m.id, t.nome, u.nome FROM cond_membros m
    JOIN cond_unidades u ON u.id = m.unidade_id LEFT JOIN cond_torres t ON t.id = u.torre_id
    WHERE m.condominio_id = (SELECT id FROM seed_alvo);
    UPDATE cond_membros SET unidade_id = NULL WHERE condominio_id = (SELECT id FROM seed_alvo) AND unidade_id IS NOT NULL;
  END IF;
  IF to_regclass('cond_reservas') IS NOT NULL THEN
    DELETE FROM cond_reservas WHERE condominio_id = (SELECT id FROM seed_alvo);
  END IF;
END $$;

DELETE FROM chamados_historico WHERE chamado_id IN (SELECT id FROM chamados WHERE condominio_id = (SELECT id FROM seed_alvo));
DELETE FROM mensagens WHERE chamado_id IN (SELECT id FROM chamados WHERE condominio_id = (SELECT id FROM seed_alvo));
DELETE FROM anexos WHERE chamado_id IN (SELECT id FROM chamados WHERE condominio_id = (SELECT id FROM seed_alvo));
DELETE FROM agendamentos WHERE chamado_id IN (SELECT id FROM chamados WHERE condominio_id = (SELECT id FROM seed_alvo));
DELETE FROM chamados WHERE condominio_id = (SELECT id FROM seed_alvo);
DELETE FROM comunicados WHERE condominio_id = (SELECT id FROM seed_alvo);
DELETE FROM cond_unidades WHERE condominio_id = (SELECT id FROM seed_alvo);
DELETE FROM cond_torres WHERE condominio_id = (SELECT id FROM seed_alvo);

-- 2) Condomínio e prazos
UPDATE cond_condominios
SET nome = 'Pontões de Santo Agostinho', prazo_urgente_horas = 24, prazo_normal_dias = 7
WHERE id = (SELECT min(id) FROM cond_condominios);

UPDATE fornecedores SET condominio_id = (SELECT min(id) FROM cond_condominios) WHERE condominio_id IS NULL;

-- 3) Torres e unidades
INSERT INTO cond_torres (condominio_id, nome, ordem)
SELECT (SELECT min(id) FROM cond_condominios), 'Bloco ' || n, n FROM generate_series(1, 3) AS n;

INSERT INTO cond_unidades (condominio_id, torre_id, nome)
SELECT t.condominio_id, t.id, 'Apto ' || (andar * 100 + apto)
FROM cond_torres t, generate_series(1, 5) AS andar, generate_series(1, 10) AS apto
WHERE t.condominio_id = (SELECT id FROM seed_alvo)
ORDER BY t.ordem, andar, apto;

INSERT INTO cond_unidades (condominio_id, torre_id, nome)
SELECT condominio_id, id, 'Cobertura' FROM cond_torres WHERE nome = 'Bloco 3' AND condominio_id = (SELECT id FROM seed_alvo);

-- 4) Chamados
-- idade_h: há quantas horas foi aberto; andamento_h / encerra_h: horas
-- depois da abertura em que passou para Em andamento / foi encerrado.
CREATE TEMP TABLE seed_chamados (
  titulo text, descricao text, categoria text, urgencia text, status text,
  email text, nome text, torre text, apto text, area_comum boolean, global boolean,
  fornecedor text, idade_h numeric, andamento_h numeric, encerra_h numeric,
  comentario_andamento text, comentario_final text
) ON COMMIT DROP;

INSERT INTO seed_chamados VALUES
  ('Vazamento no teto da garagem G2', 'Água pingando perto das vagas 30 a 34, já formou poça.', 'Manutenção', 'Urgente', 'Em andamento', 'carlos.pereira@example.com', 'Carlos Pereira', 'Bloco 1', 'Apto 302', true, true, 'Hidro Express Manutenção', 10, 2, NULL, 'Hidro Express acionada, visita hoje às 15h.', NULL),
  ('Interfone não toca', 'O interfone do apartamento não toca há 3 dias; só funciona da portaria para cá.', 'Portaria e Segurança', 'Normal', 'Aberto', 'larissa.souza@example.com', 'Larissa Souza', 'Bloco 3', 'Apto 102', false, false, NULL, 30, NULL, NULL, NULL, NULL),
  ('Lâmpada queimada no hall do 4º andar', 'Lâmpada perto do elevador, Bloco 1.', 'Manutenção', 'Normal', 'Aberto', 'thiago.barbosa@example.com', 'Thiago Barbosa', 'Bloco 1', 'Apto 404', true, false, NULL, 50, NULL, NULL, NULL, NULL),
  ('Portão da garagem travando', 'O portão para no meio do caminho e precisa ser empurrado.', 'Portaria e Segurança', 'Urgente', 'Em andamento', 'bruno.carvalho@example.com', 'Bruno Carvalho', 'Bloco 2', 'Apto 103', true, true, 'Portas & Portões Coruscant', 30, 3, NULL, 'Técnico veio, falta uma peça. Previsão de troca amanhã.', NULL),
  ('Som alto depois das 22h', 'Música alta quase todas as noites no andar de cima.', 'Convivência e Barulho', 'Normal', 'Em andamento', 'camila.rodrigues@example.com', 'Camila Rodrigues', 'Bloco 2', 'Apto 207', false, false, NULL, 60, 12, NULL, 'Notificação entregue ao morador responsável.', NULL),
  ('Infiltração na parede do quarto', 'Mancha de umidade crescendo na parede que dá para a fachada.', 'Manutenção', 'Normal', 'Em andamento', 'gustavo.ferreira@example.com', 'Gustavo Ferreira', 'Bloco 3', 'Apto 206', false, false, 'Hidro Express Manutenção', 200, 24, NULL, 'Vistoria feita; aguardando orçamento do reparo na fachada.', NULL),
  ('Elevador social do Bloco 1 parado', 'Elevador parou no 3º andar, sem ninguém dentro.', 'Manutenção', 'Urgente', 'Concluído', 'fernanda.lima@example.com', 'Fernanda Lima', 'Bloco 1', 'Apto 105', true, true, 'Elevadores Skyrise Manutenção', 120, 1, 6, 'Empresa de elevadores acionada.', 'Placa substituída, elevador liberado.'),
  ('Segunda via do boleto de condomínio', 'Não recebi o boleto deste mês por e-mail.', 'Administrativo', 'Normal', 'Concluído', 'patricia.oliveira@example.com', 'Patrícia Oliveira', 'Bloco 1', 'Apto 310', false, false, NULL, 96, 4, 20, NULL, 'Boleto reenviado para o e-mail cadastrado.'),
  ('Hall de entrada sujo após mudança', 'Muita poeira e restos de papelão no hall do Bloco 2.', 'Limpeza', 'Normal', 'Concluído', 'eduardo.martins@example.com', 'Eduardo Martins', 'Bloco 2', 'Apto 309', true, false, NULL, 72, 2, 8, NULL, 'Limpeza feita pela zeladoria.'),
  ('Câmera do portão de pedestres sem imagem', 'A câmera aparece com tela preta no monitor da portaria.', 'Portaria e Segurança', 'Urgente', 'Concluído', 'roberto.almeida@example.com', 'Roberto Almeida', 'Bloco 3', 'Apto 110', true, false, 'Portas & Portões Coruscant', 400, 2, 30, 'Fornecedor acionado.', 'Fonte da câmera trocada.'),
  ('Cheiro de gás no corredor', 'Cheiro forte de gás no corredor do 3º andar, Bloco 3.', 'Portaria e Segurança', 'Urgente', 'Concluído', 'beatriz.gomes@example.com', 'Beatriz Gomes', 'Bloco 3', 'Apto 308', true, true, NULL, 700, 0.5, 3, 'Registro geral fechado e moradores avisados.', 'Vazamento no registro do Apto 305 corrigido pela concessionária.'),
  ('Barulho de obra fora do horário', 'Furadeira às 19h de um sábado.', 'Convivência e Barulho', 'Normal', 'Cancelado', 'andre.santos@example.com', 'André Santos', 'Bloco 1', 'Apto 208', false, false, NULL, 300, NULL, 20, NULL, 'O vizinho já parou; conversamos pessoalmente.'),
  ('Dedetização das áreas comuns', 'Pedido de rotina — baratas na garagem.', 'Limpeza', 'Normal', 'Aberto', 'juliana.costa@example.com', 'Juliana Costa', 'Bloco 2', 'Apto 204', true, false, NULL, 20, NULL, NULL, NULL, NULL),
  ('Vaga de garagem ocupada por visitante', 'Carro de visitante parado na minha vaga desde ontem.', 'Convivência e Barulho', 'Normal', 'Concluído', 'vanessa.ribeiro@example.com', 'Vanessa Ribeiro', 'Bloco 2', 'Apto 406', false, false, NULL, 150, 3, 26, 'Portaria tentando localizar o dono do carro.', 'Carro retirado; visitante orientado.'),
  ('Ralo da área de serviço entupido', 'Água volta pelo ralo quando a máquina de lavar esvazia.', 'Manutenção', 'Urgente', 'Concluído', 'mariana.silva@example.com', 'Mariana Silva', 'Bloco 1', 'Apto 501', false, false, 'Hidro Express Manutenção', 240, 2, 12, 'Desentupidora agendada.', 'Coluna desobstruída.'),
  ('Queda de energia no Bloco 2', 'Sem luz nas áreas comuns do Bloco 2.', 'Manutenção', 'Urgente', 'Concluído', 'bruno.carvalho@example.com', 'Bruno Carvalho', 'Bloco 2', 'Apto 103', true, true, 'Elétrica Fiat Lux Manutenções', 900, 0.5, 5, 'Eletricista a caminho.', 'Disjuntor geral substituído.'),
  ('Chave reserva do salão de festas', 'Preciso retirar a chave do salão para sábado.', 'Administrativo', 'Normal', 'Concluído', 'thiago.barbosa@example.com', 'Thiago Barbosa', 'Bloco 1', 'Apto 404', false, false, NULL, 500, 5, 30, NULL, 'Chave entregue na portaria mediante assinatura.'),
  ('Jardim da entrada precisa de poda', 'Arbustos tampando a visão do portão.', 'Manutenção', 'Normal', 'Concluído', 'larissa.souza@example.com', 'Larissa Souza', 'Bloco 3', 'Apto 102', true, false, 'Jardim Verde Vida', 800, 24, 200, 'Poda agendada com o jardineiro.', 'Poda realizada.'),
  ('Lixeira do Bloco 3 transbordando', 'Lixo acumulado no fim de semana.', 'Limpeza', 'Normal', 'Concluído', 'gustavo.ferreira@example.com', 'Gustavo Ferreira', 'Bloco 3', 'Apto 206', true, false, NULL, 600, 3, 10, NULL, 'Coleta extra feita e horário de recolhimento reforçado.'),
  ('Atualizar cadastro de moradores', 'Novo morador no apartamento.', 'Administrativo', 'Normal', 'Cancelado', 'fernanda.lima@example.com', 'Fernanda Lima', 'Bloco 1', 'Apto 105', false, false, NULL, 1000, NULL, 48, NULL, 'Aberto em duplicidade com outro chamado.'),
  ('Torneira do jardim vazando', 'Torneira perto do playground não fecha totalmente.', 'Manutenção', 'Normal', 'Aberto', 'eduardo.martins@example.com', 'Eduardo Martins', 'Bloco 2', 'Apto 309', true, false, NULL, 5, NULL, NULL, NULL, NULL),
  ('Portão de pedestres não fecha sozinho', 'A mola do portão de pedestres parece fraca.', 'Portaria e Segurança', 'Normal', 'Aberto', 'patricia.oliveira@example.com', 'Patrícia Oliveira', 'Bloco 1', 'Apto 310', true, false, NULL, 190, NULL, NULL, NULL, NULL),
  ('Cachorro latindo o dia todo', 'Cachorro do vizinho late o dia inteiro quando os donos saem.', 'Convivência e Barulho', 'Normal', 'Concluído', 'beatriz.gomes@example.com', 'Beatriz Gomes', 'Bloco 3', 'Apto 308', false, false, NULL, 350, 10, 72, 'Carta enviada ao morador.', 'Morador contratou passeador; situação resolvida.'),
  ('Pintura descascando na escada', 'Escada do Bloco 3, entre o 1º e o 2º andar.', 'Manutenção', 'Normal', 'Em andamento', 'roberto.almeida@example.com', 'Roberto Almeida', 'Bloco 3', 'Apto 110', true, false, NULL, 100, 30, NULL, 'Incluído no orçamento de pintura do mês.', NULL),
  ('Vazamento sob a pia da cozinha', 'Água acumulando no armário da pia.', 'Manutenção', 'Urgente', 'Em andamento', 'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', 'Bloco 1', 'Apto 101', false, false, 'Hidro Express Manutenção', 6, 1, NULL, 'Encanador chega às 14h.', NULL),
  ('Cópia da ata da última assembleia', 'Preciso da ata assinada para o banco.', 'Administrativo', 'Normal', 'Concluído', 'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', 'Bloco 1', 'Apto 101', false, false, NULL, 300, 5, 40, NULL, 'Ata enviada por e-mail.'),
  ('Furadeira no domingo de manhã', 'Barulho de obra às 8h de domingo.', 'Convivência e Barulho', 'Normal', 'Aberto', 'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', 'Bloco 1', 'Apto 101', false, false, NULL, 26, NULL, NULL, NULL, NULL);

WITH cfg AS (
  SELECT id, prazo_urgente_horas, prazo_normal_dias FROM cond_condominios ORDER BY id LIMIT 1
),
base AS (
  SELECT s.*, now() - make_interval(secs => s.idade_h * 3600) AS criado
  FROM seed_chamados s
)
INSERT INTO chamados (
  condominio_id, titulo, descricao, categoria_id, urgencia, status, prazo_sla, global,
  unidade_id, area_comum, aberto_por_email, aberto_por_nome, aberto_por_unidade,
  fornecedor_id, criado_em, atualizado_em, justificativa_ultima_movimentacao, sla_alerta_prazo, sla_alerta_em
)
SELECT
  cfg.id, b.titulo, b.descricao, cat.id, b.urgencia, b.status,
  b.criado + CASE WHEN b.urgencia = 'Urgente' THEN make_interval(hours => cfg.prazo_urgente_horas)
                  ELSE make_interval(days => cfg.prazo_normal_dias) END,
  b.global,
  CASE WHEN b.area_comum THEN NULL ELSE u.id END,
  b.area_comum, b.email, b.nome, b.torre || ', ' || b.apto,
  f.id, b.criado,
  b.criado + make_interval(secs => COALESCE(b.encerra_h, b.andamento_h, 0) * 3600),
  COALESCE(b.comentario_final, b.comentario_andamento),
  -- Atrasos da demonstração não disparam e-mail aos conselheiros.
  b.criado + CASE WHEN b.urgencia = 'Urgente' THEN make_interval(hours => cfg.prazo_urgente_horas)
                  ELSE make_interval(days => cfg.prazo_normal_dias) END,
  now()
FROM base b
CROSS JOIN cfg
JOIN cond_categorias cat ON cat.condominio_id = cfg.id AND cat.nome = b.categoria
LEFT JOIN cond_torres t ON t.condominio_id = cfg.id AND t.nome = b.torre
LEFT JOIN cond_unidades u ON u.torre_id = t.id AND u.nome = b.apto
LEFT JOIN fornecedores f ON f.nome_fantasia = b.fornecedor AND f.condominio_id = cfg.id
ORDER BY b.criado;

-- 5) Histórico: abertura, início do atendimento e encerramento.
INSERT INTO chamados_historico (chamado_id, status_anterior, status_novo, autor_email, autor_nome, criado_em)
SELECT id, NULL, 'Aberto', aberto_por_email, aberto_por_nome, criado_em FROM chamados;

INSERT INTO chamados_historico (chamado_id, status_anterior, status_novo, justificativa, fornecedor_id, global, autor_email, autor_nome, criado_em)
SELECT c.id, 'Aberto', 'Em andamento', s.comentario_andamento, c.fornecedor_id, c.global,
       'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', c.criado_em + make_interval(secs => s.andamento_h * 3600)
FROM chamados c JOIN seed_chamados s ON s.titulo = c.titulo
WHERE s.andamento_h IS NOT NULL;

INSERT INTO chamados_historico (chamado_id, status_anterior, status_novo, justificativa, fornecedor_id, global, autor_email, autor_nome, criado_em)
SELECT c.id, CASE WHEN s.andamento_h IS NULL THEN 'Aberto' ELSE 'Em andamento' END, c.status, s.comentario_final,
       c.fornecedor_id, c.global,
       CASE WHEN c.status = 'Cancelado' THEN c.aberto_por_email ELSE 'tavaresrodrigo@gmail.com' END,
       CASE WHEN c.status = 'Cancelado' THEN c.aberto_por_nome ELSE 'Rodrigo Tavares' END,
       c.criado_em + make_interval(secs => s.encerra_h * 3600)
FROM chamados c JOIN seed_chamados s ON s.titulo = c.titulo
WHERE s.encerra_h IS NOT NULL;

-- 6) Algumas mensagens
INSERT INTO mensagens (chamado_id, autor_email, autor_nome, texto, visivel_condomino, criado_em)
SELECT c.id, v.email, v.nome, v.texto, v.visivel, c.criado_em + make_interval(secs => v.depois_h * 3600)
FROM (VALUES
  ('Portão da garagem travando', 'bruno.carvalho@example.com', 'Bruno Carvalho', 'Hoje de manhã travou de novo com carro saindo.', true, 20),
  ('Portão da garagem travando', 'tavaresrodrigo@gmail.com', 'Rodrigo Tavares', 'Obrigado pelo aviso. A peça chega amanhã cedo.', true, 22),
  ('Infiltração na parede do quarto', 'roberto.almeida@example.com', 'Roberto Almeida', 'Síndico, este já passou do prazo. Podemos aprovar o orçamento na próxima reunião do conselho?', false, 180),
  ('Som alto depois das 22h', 'camila.rodrigues@example.com', 'Camila Rodrigues', 'Ontem melhorou bastante, obrigada.', true, 50)
) AS v(titulo, email, nome, texto, visivel, depois_h)
JOIN chamados c ON c.titulo = v.titulo;

-- 7) Comunicados
INSERT INTO comunicados (condominio_id, titulo, corpo, categoria, fixado, autor_email, autor_nome, criado_em)
SELECT (SELECT min(id) FROM cond_condominios), v.titulo, v.corpo, v.categoria, v.fixado,
       'tavaresrodrigo@gmail.com', v.autor, now() - make_interval(days => v.dias)
FROM (VALUES
  ('Assembleia geral ordinária em 15/12', 'Convocamos todos os condôminos para a assembleia no salão de festas, às 19h30 (2ª chamada às 20h). Pauta: prestação de contas, previsão orçamentária 2027 e regulamento do salão de festas.', 'Administração', true, 'Síndico', 3),
  ('Interrupção de água na quinta-feira', 'A Copasa fará manutenção na rede e o abastecimento ficará suspenso das 9h às 14h. As caixas d''água serão cheias na véspera.', 'Manutenção', false, 'Administração', 5),
  ('Pintura das escadas do Bloco 3', 'A partir da próxima semana, as escadas do Bloco 3 serão pintadas, um andar por dia. Evite encostar nas paredes durante a secagem.', 'Manutenção', false, 'Síndico', 8),
  ('Feira de troca de livros no playground', 'No sábado, das 10h às 12h, traga livros que você já leu e troque com os vizinhos.', 'Comunidade', false, 'Conselho', 12),
  ('Achados e perdidos: chave com chaveiro azul', 'Foi encontrada uma chave com chaveiro azul perto do bicicletário. Retirar na portaria com identificação.', 'Comunidade', false, 'Portaria', 20)
) AS v(titulo, corpo, categoria, fixado, autor, dias);

-- 8) Religa os membros às unidades recriadas (mesmo bloco e número).
DO $$
BEGIN
  IF to_regclass('cond_membros') IS NOT NULL THEN
    UPDATE cond_membros m SET unidade_id = u.id
    FROM seed_membros_unidade s
    JOIN cond_torres t ON t.condominio_id = (SELECT id FROM seed_alvo) AND t.nome IS NOT DISTINCT FROM s.torre
    JOIN cond_unidades u ON u.torre_id = t.id AND u.nome = s.unidade
    WHERE m.id = s.membro_id;
  END IF;
END $$;

COMMIT;
