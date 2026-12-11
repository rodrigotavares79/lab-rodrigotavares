# lab.rodrigotavares.com.br

Subdomínio de projetos técnicos. Design minimalista, separado do site
principal (rodrigotavares.com.br), com menu horizontal fixo no topo.

## Rodar localmente

npm install
npm run dev

## Estrutura

- app/page.tsx                                  → home
- app/condominio/page.tsx                        → Gestão de Condomínio
- app/seguranca/gestao-de-riscos/page.tsx        → Gestão de Riscos
- app/seguranca/penteste/page.tsx                → Penteste
- app/seguranca/conscientizacao/page.tsx         → Programa de Conscientização
- components/Nav.tsx                             → menu horizontal com dropdown

## Adicionar um novo item ao menu

Edite components/Nav.tsx:
- Item de topo sem submenu: adicione um novo bloco `<div className="nav-item">`
  como o de "Gestão de Condomínio".
- Item dentro de "Segurança da Informação": adicione uma entrada em
  SEGURANCA_ITEMS.

## Login (Clerk)

O site inteiro fica atrás de login (feito com Clerk). Pra funcionar, é
preciso configurar 3 variáveis de ambiente no projeto da Vercel
(Settings > Environment Variables):

- NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
- CLERK_SECRET_KEY
- NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in

As duas primeiras vêm do painel do Clerk (dashboard.clerk.com > sua
aplicação > API Keys). Sem elas, o build falha.

Quem pode logar é controlado no painel do Clerk (Users > Invite), não
no código — cadastro público deve ficar desativado (User & Authentication
> Restrictions > "Allow sign-ups" desligado), pra funcionar só por convite.

## Gestão de Condomínio

Reconstrução do app que estava sendo feito no Bubble (app "tavaresrodrigo").
Schema em `db/migrations/0005_condominio_schema.sql` — rode no Neon antes de
usar o módulo (`psql "$DATABASE_URL" -f db/migrations/0005_condominio_schema.sql`).

### Versão simplificada (dez/2026)

Pensada para atender do prédio pequeno ao condomínio com várias torres:

- **4 status**: Aberto → Em andamento → Concluído, ou Cancelado. Reabrir =
  voltar para Aberto. Justificativa obrigatória só para cancelar e reabrir.
- **2 urgências**: Urgente ou Normal, escolhidas por quem abre; síndico e
  conselheiro podem ajustar (o prazo é recalculado).
- **Prazo** em tempo corrido: urgente em horas, normal em dias, definidos em
  Configurações (padrão 24 h e 7 dias). Passou do prazo, o chamado aparece
  como atrasado e os conselheiros são avisados (mesmo alerta de antes).
- **Categorias** simples, mantidas em Configurações, no lugar do Catálogo de
  Serviços (a tabela `catalogo_servicos` ficou no banco, mas não é mais usada).
- **Torres/blocos** (opcionais) e **unidades**, com cadastro em lote
  ("do andar 1 ao 15, 1 apartamento por andar"). Com uma torre só, ela não
  aparece em lugar nenhum.
- O morador é ligado à unidade em Condôminos (`unidadeCondominioId` no
  Clerk). Cadastros antigos, só com o texto, são ligados pelo rótulo.

Regras puras em `lib/condominioRegras.ts` (testes em
`tests/condominioRegras.test.mts`); leituras comuns em
`lib/condominioDados.ts`; API de configurações em `app/api/condominio-config/`.

Para aplicar no banco (SQL Editor do Neon), nesta ordem:

1. `db/migrations/0042_condominio_simplificado.sql` — cria as tabelas
   `cond_*` e converte os chamados existentes. Não apaga nada.
2. *(opcional)* `db/seeds/condominio_demo.sql` — **apaga** chamados,
   comunicados, torres e unidades do condomínio e recria dados fictícios
   (3 blocos, 151 unidades, 27 chamados). Só tabelas do condomínio.

### Reserva de áreas comuns (dez/2026)

Tela `/condominio/reservas` (todos os perfis) e painel "Áreas comuns" em
Configurações. A reserva vale na hora, por dia inteiro ou período (manhã,
tarde, noite), com opção de reservar também o dia anterior para preparação.
Regras por área: antecedência mínima e máxima, limite de reservas por
unidade no mês, taxa em % do salário mínimo (cobrada no boleto; a
administração vê o total do mês e baixa a planilha) e prazo de cancelamento
sem cobrança — depois dele, a taxa é mantida, e o síndico pode dispensar.
Uma trava no banco (`pg_advisory_xact_lock`) impede duas reservas no mesmo
horário. Regras em `lib/condominioReservas.ts` (testes em
`tests/condominioReservas.test.mts`).

Banco: `db/migrations/0043_condominio_reservas.sql` (cria o Salão de festas
com as regras padrão). Demonstração opcional:
`db/seeds/condominio_reservas_demo.sql` (apaga e recria só as reservas).

### Avisos (dez/2026)

Tela `/condominio/avisos`: todos leem; síndico e conselheiro publicam, editam,
fixam (um por vez), arquivam e reativam. "Exibir até" tira avisos
temporários do Início sozinho. Opcionalmente, o aviso vai por e-mail a cada
morador (mensagens individuais pela API de lote do Resend; só membros ativos
do condomínio). Banco:
`db/migrations/0044_condominio_avisos.sql`. Regras em
`lib/condominioAvisos.ts` (testes em `tests/condominioAvisos.test.mts`).

### Resumo do mês (dez/2026)

Substitui os Relatórios (o endereço antigo redireciona). Só para a
administração: `/condominio/resumo`, com navegação por mês. Mostra os
chamados abertos, concluídos (com % no prazo e tempo médio) e cancelados no
mês, a situação atual, os chamados por categoria e por local, e as reservas
com a cobrança por unidade para o boleto. "Baixar Excel" gera a planilha
com 6 abas no navegador (`lib/planilhaXlsx.ts`). API:
`GET /api/condominio-resumo?mes=AAAA-MM`. Sem mudança no banco.

### Documentos (dez/2026)

Tela `/condominio/documentos`, no menu de todos: regimento e convenção,
normas, contratos, atas, prestação de contas e outros, agrupados por
categoria, com busca. Só o **síndico** envia, edita e arquiva; cada
documento é visível a **todos os moradores** ou **só à administração**
(síndico e conselheiros). Arquivar tira da lista dos moradores e mantém o
arquivo; para trocar o arquivo, envia-se um novo e arquiva-se o antigo.

Arquivos (PDF, Word, Excel, imagem; até 4 MB, limite da Vercel por
requisição) ficam no mesmo Blob store privado dos anexos, em
`documentos/<condomínio>/`, e só abrem por
`/api/condominio-documentos/[id]/arquivo` (confere condomínio e
visibilidade a cada acesso; `?baixar=1` força o download). Banco:
`db/migrations/0046_condominio_documentos.sql`. Regras em
`lib/condominioDocumentos.ts` (testes em `tests/condominioDocumentos.test.mts`).

### Anexos de chamados (armazenamento privado)

Fotos e PDFs dos chamados ficam num Blob store **privado** da Vercel, separado
do store público do projeto. Crie em Vercel > projeto > Storage > Create >
Blob, com acesso **Private**, e conecte ao projeto com o prefixo de variável
`CONDOMINIO_BLOB` (gera `CONDOMINIO_BLOB_STORE_ID`, com autenticação OIDC, ou `CONDOMINIO_BLOB_READ_WRITE_TOKEN` em conexões antigas). Os arquivos só
abrem pela rota `/api/chamados/[id]/anexos/[anexoId]`, que confere a
permissão a cada acesso. Anexos antigos (store público) são migrados na
primeira abertura ou em lote pelo síndico via `POST /api/condominio-anexos/migrar`.

### Vários condomínios (dez/2026)

O sistema atende vários condomínios. Cada pessoa precisa de um **vínculo** em
`cond_membros` (condomínio, e-mail, perfil, unidade) — o login continua no
Clerk, mas sem vínculo ativo a pessoa não entra no condomínio (antes qualquer
usuário do Lab entrava como condômino). Quem tem mais de um vínculo troca de
condomínio pelo seletor no menu (cookie `condominio_ativo`, sempre conferido
contra os vínculos). Todas as consultas filtram por `condominio_id`.

- **Plataforma** (`/condominio-plataforma`): só administradores da plataforma
  (`cond_admins_plataforma`) criam condomínios, indicando o e-mail do síndico
  (que recebe convite do Clerk se ainda não tiver conta), renomeiam e
  desativam. "Importar usuários atuais" copia para `cond_membros` os perfis
  antigos gravados no metadata do Clerk.
- **Condôminos**: o síndico cadastra pelo e-mail (convite automático se a
  pessoa ainda não tem conta), muda perfil/unidade e remove do condomínio —
  remover só desativa o vínculo; a conta no Clerk continua (pode ser usada em
  outro condomínio ou no sistema de riscos).
- `scripts/seed-condominos.js` ainda grava no metadata do Clerk: depois de
  rodá-lo, use "Importar usuários atuais" na Plataforma.

Banco: `db/migrations/0045_condominio_multicondominio.sql` (cria as tabelas,
cadastra o administrador e o síndico do condomínio atual). Os seeds de
demonstração só mexem no primeiro condomínio.

Perfis: `sindico`, `conselheiro`, `conselheiro_admin` ou `condomino`. Só o
**síndico** edita: movimenta chamados, mantém cadastros, configurações,
avisos e reservas de terceiros, e gerencia condôminos. O **conselheiro** vê
todos os chamados e as telas da administração, mas não altera nada; pode
escrever mensagens nos chamados, inclusive nota interna para o síndico
(dez/2026). O condômino só vê os chamados que abriu, mais os marcados como
"visível a todos".

### Sucessão de síndico (conselheiro-admin)

Só pode existir **um síndico** e **um conselheiro-admin** por vez — a API
bloqueia um segundo cadastro de qualquer um dos dois (`409`).

O síndico não promove outro usuário a síndico diretamente. Pra trocar de
síndico (fim de mandato, por exemplo), o fluxo é:

1. O síndico elege um condômino como **conselheiro-admin** (editando o
   perfil dele em Manutenção de Condôminos). Isso abre um prazo de **30 dias
   úteis**, gravado em `cond_membros.conselheiro_admin_prazo_ate`.
2. Dentro do prazo, o conselheiro-admin tem as funções de condômino, mais o
   poder exclusivo de cadastrar o novo síndico (`POST
   /api/condominio-cadastrar-sindico`). Em tudo mais que é exclusivo de
   síndico (dashboard, todos os chamados, lista de condôminos), ele só
   visualiza — não edita.
3. Ao cadastrar o novo síndico, ele escolhe o que acontece com o síndico
   atual: rebaixar para Conselheiro, rebaixar para Condômino, ou Remover do
   condomínio (desativa só o vínculo — para o caso de síndico profissional,
   não-morador). Essa decisão não é automática, depende da assembleia.
4. Depois disso, o novo síndico decide se mantém ou remove o conselheiro-admin
   (edição normal de perfil).

O prazo é renovável a qualquer momento, tanto pelo síndico quanto pelo
próprio conselheiro-admin (`POST
/api/condominio-usuarios/[id]/renovar-prazo`). Faltando 7 dias úteis pro
vencimento, o conselheiro-admin recebe um aviso em tela (banner na página de
Manutenção de Condôminos) e um e-mail único por ciclo (via Resend — precisa
de `RESEND_API_KEY` configurada; sem ela, só o aviso em tela funciona). Se o
prazo vencer sem renovação, o usuário continua marcado como conselheiro-admin
(histórico), mas a ação de cadastrar síndico fica bloqueada até alguém
renovar.

## Deploy

Mesmo fluxo dos outros projetos: repositório próprio no GitHub, importado
como projeto separado na Vercel, domínio lab.rodrigotavares.com.br
apontado via Cloudflare (CNAME).

## Gestão de Riscos — Auditoria de Planos

Planos de ação só podem ser concluídos com pelo menos uma evidência anexada.
Ao concluir, o plano entra na fila da **Auditoria de Planos**
(`/seguranca/gestao-de-riscos/auditoria`), onde é classificado como
**Conforme** (comentário opcional) ou **Não conforme** (comentário
obrigatório; o plano volta a ficar Aberto). Um risco só pode ser marcado como
Mitigado quando todos os seus planos estiverem Conforme.

- Schema: `db/migrations/0014_auditoria_planos_acao.sql` (rode no Neon antes de usar).
- Evidências: Blob store privado. Usa `RISCOS_BLOB_*` se existir; senão, o
  store privado do Condomínio (`CONDOMINIO_BLOB_*`), na pasta `riscos/evidencias/`.

## Gestão de Riscos — Perfis de acesso

Definidos no Clerk, em Users > usuário > Metadata > Public, chave `perfilRiscos`.
As regras valem nas rotas de API (o menu e as telas só escondem o que o perfil
não pode usar).

| `perfilRiscos` | Perfil | Pode |
|---|---|---|
| *(sem a chave)* ou `"usuario"` | Usuário comum | Ler e emitir relatórios. Não cadastra nada e não vê auditoria. |
| `"analista_grc"` | Analista GRC | Ler tudo, cadastrar/editar riscos e planos de ação, ver a auditoria. |
| `"coordenador"` / `"gerente"` | Coordenador / Gerente | Ler tudo, cadastrar/editar riscos e aplicar validações de conformidade. Não edita planos de ação (segregação de funções). |
| `"administrador"` | Administrador | Tudo. |

Exemplo: `{"perfilRiscos": "administrador"}`. Valores antigos ainda aceitos:
`"gestor"` = gerente, `"analista_senior"` = analista GRC.

## Gestão de Riscos — Assessments (B28)

Assessments de segurança sob demanda (ambiente, projeto ou área de negócio),
com banco de 145 perguntas em 17 áreas, maturidade por área e riscos
registrados a partir das respostas.

- Schema e banco de perguntas: `db/migrations/0036_assessments.sql` (rode no
  Neon antes de usar: `psql "$DATABASE_URL" -f db/migrations/0036_assessments.sql`).
- Regras (maturidade, fluxo de revisão, sugestão de risco):
  `lib/assessmentRegras.ts`, testadas em `tests/assessmentRegras.test.mts`.
- Permissões: seção B28 de `docs/matriz-permissoes.md`.
- Telas: `app/seguranca/gestao-de-riscos/assessments/` (lista e criação) e
  `assessments/[id]` (questionário com gravação automática por resposta,
  progresso e maturidade por área, envio para revisão, aprovação e devolução).
- API: `GET/POST /api/assessments`, `GET/PATCH /api/assessments/[id]`,
  `PUT /api/assessments/[id]/respostas`, `POST /api/assessments/[id]/status`,
  `GET /api/assessments/[id]/sugestao-risco?pergunta=ID` e
  `GET /api/assessments/[id]/relatorio`.
- Registrar risco: o botão nas respostas Não/Parcial abre
  `cadastro-de-riscos?assessment=ID&pergunta=ID` com projeto, categoria, causa
  e ponto de gatilho preenchidos; `POST /api/cadastro-risco` com
  `origemAssessment` grava o vínculo em `assessment_riscos`.
- Relatório: `relatorio-assessment/[id]` (sem a moldura, para imprimir ou
  salvar em PDF). Concluído lê a foto gravada na conclusão; antes disso, prévia.

## Gestão de Riscos — Unidades organizacionais e localidades (B30)

Todo risco pertence a uma unidade organizacional (níveis do organograma, B33:
Presidência, Hiperintendência, Superintendência, Diretoria, Gerência Geral,
Gerência Executiva, Gerência e Área — quem responde) e pode ter uma localidade (onde acontece) e um projeto
(contexto, agora opcional). Vale também para ativos críticos e assessments.

- Schema: `db/migrations/0038_unidades_localidades.sql` (rode no Neon antes
  do deploy). Troca `solicitacoes_projeto` por `solicitacoes_cadastro`, que
  atende projeto, unidade e localidade.
- Regras: `lib/estruturaRegras.ts` (testes em `tests/estruturaRegras.test.mts`).
- Telas: Administração → `unidades` e `localidades`; pedidos de inclusão em
  `components/riscos/SolicitarCadastro.tsx` e `PainelSolicitacoes.tsx`;
  campos para os formulários em `components/riscos/SeletoresEstrutura.tsx`.
- API: `GET/POST /api/unidades`, `PATCH /api/unidades/[id]`,
  `GET/POST /api/localidades`, `PATCH /api/localidades/[id]`,
  `GET/POST /api/solicitacoes-cadastro`, `POST /api/solicitacoes-cadastro/[id]`.


## Gestão de Riscos — Importação em lote dos cadastros (B31)

Unidades organizacionais, localidades e projetos podem ser cadastrados um a um (tela) ou em lote:
botão **Importar lista (CSV)** em cada tela da Administração, com modelo para baixar
(`public/templates/modelo-*.csv`), prévia linha a linha e gravação só das linhas válidas.
Regras em `lib/importacaoCadastros.ts` (testes em `tests/importacaoCadastros.test.mts`);
rota `POST /api/importar-cadastros` (`gerirUsuarios`, `simular` para a prévia).


## Gestão de Riscos — Unidade, localidade e projeto nos cadastros (B32)

Riscos, ativos críticos e assessments pedem a unidade organizacional (obrigatória),
a localidade (opcional, em branco = Corporativo) e o projeto (opcional). Painel
"Onde está o risco" na tela do risco, filtros e atribuição em lote na lista de riscos,
coluna "Unidade organizacional" na importação por CSV e item de menu "Riscos sem unidade".
Regras em `lib/estruturaRegras.ts` (`validarEstrutura`, `ativoCompativel`,
`correspondeUnidade`, `acharUnidadePorTexto`) e `lib/estruturaServidor.ts` (`conferirEstrutura`).


## Gestão de Riscos — Níveis do organograma (B33)

As unidades seguem os níveis do organograma da FIEMG: Presidência, Hiperintendência,
Superintendência, Diretoria, Gerência Geral, Gerência Executiva, Gerência e Área.
A unidade-mãe pode ser de qualquer nível acima (grau menor em `GRAU_NIVEL`); a Presidência
fica no topo e, sem mãe, só ficam Presidência e unidades de grau 2. Migração
`db/migrations/0039_niveis_organograma.sql`.

## Gestão de Riscos — Tipos de ativo (B35)

Administração → Tipos de ativo: cadastro e manutenção dos tipos usados no inventário de
ativos críticos (antes fixos no código). Tabela `tipos_ativo` (migração `0040_tipos_ativo.sql`),
rotas `GET/POST /api/tipos-ativo` e `PATCH /api/tipos-ativo/[id]`, regras em
`validarTipoAtivo` (`lib/ativosCriticos.ts`).

## Gestão de Riscos — Relatórios por unidade e localidade (B36)

Dashboard, Relatório Executivo, Tendências e KRIs com filtro por unidade organizacional
(somando as de baixo), localidade e projeto (`components/riscos/FiltrosEscopo.tsx`,
`lib/escopoRiscos.ts`, `lib/escopoServidor.ts`). Fotos mensais por unidade:
`db/migrations/0041_fotos_por_unidade.sql`.
## Gestão de Riscos — Cadastros da Administração (B29)

Projetos, solicitações de inclusão de projeto, parâmetros da política e
perguntas dos assessments são mantidos pela tela (menu Administração), sem
alteração direta no banco.

- Schema: `db/migrations/0037_cadastro_projetos.sql` (projetos ganham
  `ativo`, descrição e autoria; nova tabela `solicitacoes_projeto`).
- Regras: `lib/projetosRegras.ts`, `lib/parametrosRegras.ts` e a seção de
  banco de perguntas de `lib/assessmentRegras.ts`, com testes.
- Telas: `projetos`, `parametros` e `perguntas-assessment`. O link
  "Solicitar inclusão" fica embaixo do campo Projeto nos cadastros de risco,
  ativo crítico e assessment (`components/riscos/SolicitarProjeto.tsx`).
- API: `GET/POST /api/projetos` (`?ativos=1`, `?detalhes=1`),
  `PATCH /api/projetos/[id]`, `GET/POST /api/solicitacoes-cadastro` (B30), `GET/PUT /api/parametros-riscos`,
  `GET/POST /api/assessments/perguntas`, `PATCH /api/assessments/perguntas/[id]`.
- Permissões: seção B29 de `docs/matriz-permissoes.md`.

## Gestão de Riscos — Conformidade

Tela `/seguranca/gestao-de-riscos/conformidade`, visível para todos os perfis e
sem edição. Cada risco é comparado automaticamente com CIS Controls v8.1, NIST
CSF 2.0 e ISO/IEC 27001:2022 (Anexo A), a partir do texto do risco (gatilho,
resultado potencial, categoria e fatores). O catálogo de temas, palavras-chave
e controles fica em `lib/conformidadeFrameworks.ts` — para ajustar o
mapeamento, edite esse arquivo.

## Gestão de Riscos — Marca Carcará

O módulo Gestão de Riscos usa a marca **Carcará — Gestão de Riscos de TI**.

- Ícone: `components/riscos/MarcaCarcara.tsx` (`IconeCarcara` e `AssinaturaRelatorio`) e `app/seguranca/gestao-de-riscos/icon.svg` (ícone da aba).
- Nome em Archivo Black (variável `--font-marca`, carregada em `RiscosShell`); textos em Inter.
- Paleta: Carvão `#1F1A17`, Urucum `#E8590C`, Bico `#F2A541`, Areia `#F6F3EE`.
- O Urucum é só destaque de marca e navegação. Vermelho, laranja, amarelo e verde continuam reservados para a criticidade dos riscos.
- A marca aparece na barra superior do módulo, nos títulos das abas, nos cabeçalhos e rodapés dos relatórios impressos, no Guia de uso, no menu e na home do lab e no e-mail de confirmação de cadastro.
