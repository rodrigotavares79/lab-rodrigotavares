# Gestão de Riscos — perfis e matriz de permissões

Fonte no código: `lib/perfisRiscos.ts` (mantenha os dois iguais). Testes:
`tests/perfisRiscos.test.mts` e `tests/rotasProtegidas.test.mts`.

O perfil fica no Clerk, no `publicMetadata`, chave `perfilRiscos`. Exemplo:
`{"perfilRiscos": "analista_grc"}`. Administrador e CISO o definem pela tela
**Administração → Usuários e perfis**, sem precisar do painel do Clerk.
Conta **sem a chave** não tem acesso nenhum ao módulo (ex.: moradores do
Gestão de Condomínio).

| Perfil (`perfilRiscos`) | Rótulo | Ler | Editar riscos | Editar planos | Ver auditoria | Auditar | Gerir usuários |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| *(sem a chave)* | Sem acesso | — | — | — | — | — | — |
| `usuario` | Leitura | ✓ | — | — | — | — | — |
| `analista_grc` | Analista GRC | ✓ | ✓ | ✓ | ✓ | — | — |
| `auditor` | Auditor | ✓ | — | — | ✓ | ✓ | — |
| `coordenador` | Coordenador | ✓ | ✓ | — | ✓ | ✓ | — |
| `gerente` | Gerente | ✓ | ✓ | — | ✓ | ✓ | — |
| `ciso` | CISO | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| `administrador` | Administrador | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Valores antigos aceitos: `gestor` = `gerente`, `analista_senior` = `analista_grc`.
Valor desconhecido = Leitura.

## O que cada permissão libera

- **Ler**: todas as telas e APIs de consulta do módulo (Início, Dashboard,
  riscos, planos, evidências, relatórios executivos, conformidade).
- **Editar riscos**: cadastrar e importar riscos, reavaliar (status,
  impacto/probabilidade inerentes, revisão periódica), fatores de risco.
- **Editar planos**: criar e editar planos de ação, ações e evidências.
- **Ver auditoria**: Auditoria de Planos, Relatório de Auditoria, log de
  alterações (CSV) e registros de auditoria na linha do tempo.
- **Auditar**: classificar planos como Conforme / Não conforme.
- **Gerir usuários**: convidar por e-mail, mudar perfis e remover o acesso
  ao módulo (tela Usuários e perfis).

## Usuários e perfis

- Só **Administrador** e **CISO** gerenciam usuários.
- Ninguém altera o próprio perfil.
- Só um Administrador concede, altera ou convida o perfil Administrador.
- O último Administrador não pode ser rebaixado.
- Remover o acesso grava `perfilRiscos = "sem_acesso"`; a conta continua no
  lab (os metadados de outros módulos não são tocados).
- Com SSO, `perfilRiscosOrigem = "grupo"` marca o perfil definido por grupo
  do provedor de identidade: a tela o mostra travado.
- Cada convite, mudança e remoção grava em `log_alteracoes` (tabela
  `usuarios`), com autor, valor anterior e novo.
- Regras em `lib/perfisRiscos.ts` (`validarMudancaPerfil`, `validarConvite`),
  testadas em `tests/gestaoUsuarios.test.mts`.

## Dono do risco e inventário de ativos (B14)

- Todo risco novo tem um **dono**, distinto de quem levantou: um usuário do módulo ou um **contato de negócio** sem acesso ao sistema (tela "Contatos de negócio"). Definir ou trocar o dono exige `editarRiscos`.
- Risco com dono externo tem sempre um **ponto focal** com perfil **Analista GRC**, que atualiza o risco em nome do dono. A aprovação de aceitação (B16) continua exigindo usuário com alçada; a concordância do dono externo vai na Carta de Risco.
- Contatos de negócio e o inventário de **ativos e processos críticos** é consultado por qualquer perfil com `ler` e cadastrado/editado por quem tem `editarRiscos`.
- A lista de usuários (para escolher dono ou responsável por ação) é liberada para quem tem `editarRiscos` ou `editarPlanos`.

## Catálogo de cenários e risco corporativo (B27)

- O catálogo é consultado por qualquer perfil com `ler`; criar, editar, inativar cenários, ligar riscos a cenários e registrar risco corporativo exige `editarRiscos`.
- O risco corporativo é um risco do projeto "Corporativo (transversal)" e segue as mesmas regras dos demais (dono, planos, aceitação com alçada, revisão).

## Controles existentes (B15)

- O cadastro exige ao menos um controle existente (fator de risco com controle) ou a declaração "sem controles" com justificativa. Declarar ou desfazer exige `editarRiscos`.
- Plano de ação pode indicar o controle que implementa; quando o plano é auditado como Conforme (perfil com `auditar`), o controle passa a "Implementado e validado" e o nível atual é recalculado.

## Alçada de aceitação de risco (B16)

Aceitar um risco exige uma Carta de Risco (PDF ou DOCX) e a aprovação de alguém com alçada para o nível **atual** do risco (se o risco mudar de nível depois do pedido, vale a alçada do nível novo):

| Nível do risco | Quem pode aprovar |
|---|---|
| Baixo / Médio | Coordenador, Gerente, CISO |
| Alto | Gerente, CISO |
| Crítico | CISO |

- O solicitante nunca aprova a própria aceitação (segregação de funções); tentativas bloqueadas são registradas em `eventos_seguranca` (`aceitacao_bloqueada`).
- O perfil Administrador **não** tem alçada de aceitação: administra o sistema, não assume risco de negócio.
- A aceitação vale de 1 a 24 meses (padrão 12). Ao vencer, o risco aparece em "Revisões vencidas".
- Trocar a opção de tratamento para algo diferente de "Aceitar" revoga a aceitação pendente ou vigente.

## Regras adicionais

- **Segregação de funções (B07)**: mesmo com a permissão Auditar, ninguém
  audita um plano que criou ou em que é responsável por alguma ação, nem
  plano com ação sem responsável vinculado. Vale também para Administrador.
- **Estados congelados**: risco Mitigado e plano Conforme não podem ser
  alterados por nenhum perfil.
- Toda rota de API do módulo confere a permissão no servidor; a interface
  só esconde o que o perfil não pode usar.

## Pendente

- **Dono do risco**: depende do campo "dono do risco" (B14). Quando existir,
  o dono poderá editar o próprio risco e seus planos.

## Apetite e tolerância a risco (B18)

- Qualquer perfil com `ler` consulta a versão vigente, a proposta pendente e o histórico.
- Propor uma nova versão exige `editarRiscos`. Só cabe uma proposta pendente por vez.
- Aprovar ou recusar: **CISO** (e **Administrador**, para operar a demonstração). Quem propôs a versão não decide sobre ela; tentativas sem alçada ou do próprio proponente ficam em `eventos_seguranca`.
- Ao aprovar, a versão vira Vigente e a anterior, Substituída. Cada risco ativo é comparado pelo **nível atual** com o apetite e a tolerância da sua categoria; acima da tolerância aparece em destaque na lista, no menu ("Acima da tolerância") e no Relatório Executivo.

## Indicadores-chave de risco — KRIs (B21)

- Qualquer perfil com `ler` consulta os KRIs, as medições e a tendência.
- Cadastrar, ajustar limiares, inativar, registrar medição e importar CSV exigem `editarRiscos`.
- Medição no vermelho (a mais recente do KRI) antecipa a revisão do risco vinculado: ele entra na fila "Revisões vencidas" até ser reavaliado.

## Exposição financeira (B23)

- Qualquer perfil com `ler` vê a estimativa na tela do risco e o ranking no Relatório Executivo.
- Estimar, revisar ou remover exige `editarRiscos` (risco mitigado não pode ser alterado).
- Frequência anual e perda por evento em faixas (mín, provável, máx); a perda pode ser calculada pelo custo de indisponibilidade por hora do ativo crítico × horas de parada.

## Mapeamento curado de frameworks (B24)

- Qualquer perfil com `ler` vê a cobertura, as lacunas e os controles de cada risco na tela de Conformidade.
- Confirmar (com status Implementado / Parcial / Ausente), descartar, desfazer ou incluir controle manualmente exige `editarRiscos`; o mesmo vale para a biblioteca de controles de cada cenário.
- Palavra-chave e biblioteca só sugerem: a cobertura considera apenas controles confirmados.

## Assessments de segurança (B28)

- Qualquer perfil com `ler` consulta assessments e relatórios.
- Criar um assessment, responder o questionário e registrar riscos a partir de uma resposta exigem `editarRiscos`, e só enquanto o assessment está em **Rascunho**.
- Enviar para revisão exige todas as perguntas das áreas escolhidas respondidas (objetiva com Sim / Não / Parcial / N/A; descritiva com texto).
- Aprovar (Concluído) ou devolver a Rascunho (com motivo obrigatório) exige `auditar`. **Quem conduziu não revisa o próprio assessment**: a regra está em `lib/assessmentRegras.ts` e também numa restrição do banco (`revisor_email` diferente de `analista_email`).
- Concluído trava o assessment; o relatório guarda uma foto (`snapshot`) das respostas, da maturidade e dos riscos vinculados naquele momento.
- Relatório (prévia antes da conclusão, versão aprovada depois): qualquer perfil com `ler`.
- Uma resposta Não ou Parcial **sugere** um risco (categoria, causa e ponto de gatilho pré-preenchidos); o analista decide se registra, pelo cadastro de riscos normal (exige `editarRiscos` e o assessment em Rascunho). O vínculo fica em `assessment_riscos`; a Fonte do risco é escolhida na lista do próprio cadastro.

## Cadastros da Administração (B29)

- **Projetos** (Administração → Projetos): cadastrar, renomear, descrever, desativar e reativar exige `gerirUsuarios` (Administrador e CISO). Projeto não se exclui: inativo sai das listas de cadastro (riscos, ativos críticos, assessments) e continua nos filtros, relatórios e no histórico. Nome único, sem diferenciar maiúsculas, acentos e espaços.
- **Solicitação de inclusão de projeto**: quem tem `editarRiscos` e não acha o projeto pede a inclusão pelo link embaixo do campo Projeto, com justificativa. Administrador ou CISO aprova (cria o projeto ou aponta um existente, reativando-o se preciso) ou recusa com motivo. Quem pediu não decide a própria solicitação e vê a decisão no mesmo lugar onde pediu. O menu mostra o número de solicitações pendentes.
- **Parâmetros da política** (prazo de tratamento e periodicidade de revisão por nível): consulta com `ler`, alteração com `gerirUsuarios`. Nível mais grave tem revisão igual ou mais frequente que um mais leve.
- **Perguntas dos assessments**: cadastrar, corrigir e ativar/desativar exige `gerirUsuarios`. Texto e tipo só mudam enquanto a pergunta não tem respostas; depois, desativa-se e cadastra-se outra. Pergunta não se exclui.
- Tudo grava em `log_alteracoes` com autor, valor anterior e novo.

## Unidades organizacionais e localidades (B30)

- **Unidades organizacionais** (Administração → Unidades organizacionais): hierarquia nos níveis do organograma (B33: Presidência, Hiperintendência, Superintendência, Diretoria, Gerência Geral, Gerência Executiva, Gerência e Área; a unidade-mãe pode ser de qualquer nível acima). Cadastrar, editar (nome, sigla, responsável, unidade-mãe), desativar e reativar exige `gerirUsuarios`. Unidade não se exclui e só se desativa sem unidades ativas abaixo; o nível não muda depois de cadastrado.
- **Localidades** (Administração → Localidades): sede, escola, clube, unidade de negócio, data center ou outro, com cidade e UF. Mesmas regras de `gerirUsuarios` e de desativação.
- **Pedidos de inclusão**: o mesmo fluxo dos projetos (B29) vale para unidade e localidade. Quem tem `editarRiscos` pede pelo link embaixo do campo; Administrador ou CISO aprova (podendo ajustar nome, nível, unidade-mãe, tipo, cidade e UF, ou apontar um registro existente) ou recusa com motivo. Quem pediu não decide o próprio pedido.
- Consulta das listas: qualquer perfil com `ler`.

## Importação em lote dos cadastros (B31)

- Nas telas de Unidades organizacionais, Localidades e Projetos, o botão **Importar lista (CSV)** cadastra vários registros de uma vez. Exige `gerirUsuarios` (rota `POST /api/importar-cadastros`).
- Fluxo: baixar o modelo (`public/templates/modelo-unidades.csv`, `modelo-localidades.csv`, `modelo-projetos.csv`), preencher no Excel ou Google Sheets, enviar o arquivo (ou colar a lista) e conferir a **prévia linha a linha** antes de gravar. Até 500 linhas por arquivo.
- Só as linhas válidas são gravadas. Linhas que já existem ficam como "Já existe"; repetidas no arquivo, com nível, tipo, UF ou e-mail inválido, com unidade-mãe não encontrada, ambígua ou inativa, ou que apontam para registro inativo ficam como "Com erro", com o motivo.
- Unidades: a coluna "Pertence a" aceita nome, sigla ou caminho ("DTI > GINF"); a unidade-mãe pode estar no próprio arquivo, em qualquer linha, e é gravada antes das filhas.
- Cada registro importado grava em `log_alteracoes` com o autor, como no cadastro manual.

## Unidade, localidade e projeto nos cadastros (B32)

- **Risco, ativo crítico e assessment** passam a pedir a **unidade organizacional** (obrigatória em todo cadastro novo e em toda edição), a **localidade** (opcional; em branco = Corporativo) e o **projeto** (opcional). Unidade, localidade ou projeto inativos não entram em cadastro novo; o que um registro já tem continua aceito.
- **Ativo × risco**: o ativo vinculado precisa ser do mesmo projeto do risco quando os dois têm projeto; ativo sem projeto, ou risco sem projeto, combina com qualquer um.
- **Onde está o risco** (painel na tela do risco): quem tem `editarRiscos` define ou troca unidade, localidade e projeto, em qualquer status, para completar riscos antigos.
- **Lista de riscos**: filtros por unidade (a unidade escolhida soma as de baixo; "Sem unidade definida" = `?unidade=sem`), localidade (`?localidade=corp` = Corporativo) e "Sem projeto". Quem tem `editarRiscos` marca riscos na lista e define a unidade (e a localidade) de todos de uma vez (`POST /api/riscos/estrutura-lote`, até 500).
- **Importação de riscos por CSV**: coluna "Unidade organizacional" obrigatória (sigla, nome ou caminho "DTI > Gerência"), "Localidade" opcional, "Projeto" opcional.
- **Riscos repetidos**: a comparação vale dentro do mesmo projeto ou, para riscos sem projeto, dentro da mesma unidade.
- Menu: "Riscos sem unidade", com contador.

## Unidade do ativo no lugar da área responsável (B34)

- O campo "Área responsável" (texto livre) saiu do inventário de ativos críticos, da lista de riscos e do painel Responsabilidade. Quem cuida do ativo passa a ser a **unidade organizacional do ativo** (B32); na lista de riscos o filtro é o de unidade organizacional.
- Os 16 ativos existentes foram convertidos: Sistemas → Sistemas Integrados; Infraestrutura → Infraestrutura Digital e Cibersegurança; Comercial → Gerência Geral Comercial; Operações → Operações. A coluna `area_responsavel` continua no banco só como histórico.

## Tipos de ativo (B35)

- **Administração → Tipos de ativo**: cadastrar, renomear, descrever, desativar e reativar exige `gerirUsuarios` (Administrador e CISO); consulta com `ler`.
- Os tipos ficam na tabela `tipos_ativo` (migração 0040), com a carga inicial Sistema, Processo, Infraestrutura, Dados e Fornecedor. `sistemas_criticos.tipo` é chave estrangeira para o nome do tipo, com `ON UPDATE CASCADE`: renomear um tipo renomeia nos ativos que o usam.
- Tipo não se exclui. Desativado, some da lista de ativos novos; os ativos que já o usam continuam com ele e podem ser editados sem trocar de tipo. Pelo menos um tipo fica sempre ativo. Nome único, sem diferenciar maiúsculas, acentos e espaços.
- Tudo grava em `log_alteracoes`.

## Relatórios e dashboard por unidade e localidade (B36)

- Dashboard, Relatório Executivo, Tendências e KRIs filtram por **unidade organizacional** (a unidade escolhida soma as que estão abaixo dela; "Sem unidade definida" também é um recorte), **localidade** ("Corporativo" = sem localidade) e **projeto**. Mesmas permissões de antes (`ler`).
- APIs: `/api/dashboard`, `/api/relatorio` e `/api/evolucao-riscos` aceitam `?unidade=<id|sem>&localidade=<id|corp>&projetoId=<id>`; `lib/escopoRiscos.ts` (regras) e `lib/escopoServidor.ts` (lista de riscos do recorte). Os indicadores (`lib/indicadoresRiscos.ts`) usam a mesma lista, então números e links para a lista de riscos batem.
- Dashboard: consolidado por unidade (na unidade logo abaixo da Presidência ou da unidade filtrada; clique abre o recorte) além do consolidado por projeto.
- Fotos mensais (B22) passam a existir também por unidade (migração 0041, coluna `unidade_id`), gravadas para as unidades com riscos nelas ou abaixo. A série histórica por unidade começa no mês da implantação; com localidade (ou filtros combinados), a tendência mostra só a posição atual.

## Matrizes RBAC e SoD na tela (B37)

- No fim de **Administração → Usuários e perfis** ficam a **Matriz RBAC** (perfis × permissões e alçadas de decisão) e a **Matriz SoD** (funções que a mesma pessoa não acumula, o que o sistema faz, onde é aplicado e onde a tentativa fica registrada), mais os conflitos no nível do perfil com o controle compensatório.
- As tabelas são geradas de `lib/perfisRiscos.ts` (matriz e alçadas) e `lib/sodRiscos.ts` (regras SoD e conflitos); ao criar uma regra de segregação nova, registre-a em `REGRAS_SOD`. Teste em `tests/sodRiscos.test.mts` garante que só o Administrador acumula permissões em conflito.
