// B37 · Matriz de segregação de funções (SoD) do Gestão de Riscos, exibida
// na tela Usuários e perfis junto com a matriz RBAC (lib/perfisRiscos.ts).
// Módulo puro, testado em tests/sodRiscos.test.mts. As regras listadas aqui
// são as que o sistema já aplica nas rotas e no banco; ao criar uma regra
// nova de SoD, registre-a também aqui.

// Sem imports (como os demais módulos testados com node --test): a matriz de
// permissões entra como parâmetro em perfisEmConflito.
type Permissao = "ler" | "editarRiscos" | "editarPlanos" | "verAuditoria" | "auditar" | "gerirUsuarios";

export type RegraSod = {
  /** Função que não pode se acumular com a outra na mesma transação. */
  funcaoA: string;
  funcaoB: string;
  /** O que o sistema faz. */
  regra: string;
  /** Onde a regra é aplicada. */
  controle: string;
  /** Registro da tentativa bloqueada, quando há. */
  registro: string | null;
};

export const REGRAS_SOD: RegraSod[] = [
  {
    funcaoA: "Criar o plano de ação ou ser responsável por uma ação dele",
    funcaoB: "Auditar o mesmo plano (Conforme / Não conforme)",
    regra: "Bloqueia a auditoria; vale também para o Administrador. Plano com ação sem responsável vinculado não é auditado.",
    controle: "Rota da auditoria (regras em lib/regrasAuditoria)",
    registro: "eventos_seguranca: auditoria_bloqueada_segregacao",
  },
  {
    funcaoA: "Solicitar a aceitação de um risco",
    funcaoB: "Aprovar a própria aceitação",
    regra: "Bloqueia a decisão; a aprovação exige alçada pelo nível atual do risco.",
    controle: "Rota de decisão da aceitação",
    registro: "eventos_seguranca: aceitacao_bloqueada",
  },
  {
    funcaoA: "Administrar o sistema",
    funcaoB: "Assumir risco de negócio (aprovar aceitação)",
    regra: "O perfil Administrador não tem alçada de aceitação em nenhum nível.",
    controle: "Matriz de alçada (ALCADA_ACEITACAO)",
    registro: "eventos_seguranca: aceitacao_bloqueada",
  },
  {
    funcaoA: "Propor nova versão do apetite e da tolerância",
    funcaoB: "Aprovar ou recusar a mesma versão",
    regra: "Bloqueia a decisão de quem propôs; só CISO (e Administrador, na demonstração) decide.",
    controle: "Rota de decisão do apetite",
    registro: "eventos_seguranca: apetite_decisao_bloqueada",
  },
  {
    funcaoA: "Conduzir um assessment",
    funcaoB: "Revisar (concluir ou devolver) o mesmo assessment",
    regra: "Bloqueia a revisão de quem conduziu.",
    controle: "Rota de status do assessment e restrição do banco (revisor ≠ analista)",
    registro: null,
  },
  {
    funcaoA: "Pedir a inclusão de projeto, unidade ou localidade",
    funcaoB: "Decidir o próprio pedido",
    regra: "Bloqueia a decisão; outro Administrador ou CISO aprova ou recusa.",
    controle: "Rota de decisão dos pedidos de inclusão",
    registro: null,
  },
  {
    funcaoA: "Gerir usuários e perfis",
    funcaoB: "Alterar o próprio perfil ou conceder Administrador sem ser Administrador",
    regra: "Ninguém altera o próprio perfil; só Administrador concede, altera ou convida Administrador; o último Administrador não é rebaixado.",
    controle: "Regras de lib/perfisRiscos (validarMudancaPerfil, validarConvite)",
    registro: "log_alteracoes (toda mudança de perfil e convite)",
  },
  {
    funcaoA: "Levantar o risco (Levantado por)",
    funcaoB: "Ser registrado como outra pessoa no levantamento",
    regra: "\"Levantado por\" é sempre o usuário logado; o valor enviado pelo navegador é ignorado.",
    controle: "Rota de cadastro do risco",
    registro: "log_alteracoes",
  },
];

/** Pares de permissões que não deveriam estar no mesmo perfil. */
export const CONFLITOS_PERMISSAO: { a: Permissao; b: Permissao; motivo: string; compensacao: string }[] = [
  {
    a: "editarPlanos",
    b: "auditar",
    motivo: "Quem executa planos de ação não deve auditá-los.",
    compensacao: "Regra por plano: ninguém audita plano que criou ou em que tem ação.",
  },
  {
    a: "gerirUsuarios",
    b: "editarPlanos",
    motivo: "Quem concede acesso não deve executar o tratamento que depois será auditado.",
    compensacao: "Regras por plano e por perfil; toda mudança de perfil fica na trilha.",
  },
];

/** Perfis que acumulam as duas permissões de um conflito. */
export function perfisEmConflito<P extends string>(
  matriz: Record<P, Record<Permissao, boolean>>,
  perfis: readonly P[],
  a: Permissao,
  b: Permissao
): P[] {
  return perfis.filter((p) => matriz[p][a] && matriz[p][b]);
}
